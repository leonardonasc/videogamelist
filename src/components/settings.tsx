"use client";

import { X } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import { type GameCard, MAX_FAVORITES, type UserCard } from "@/lib/shared";
import { createPassword, saveAvatar, setFavorites, updateProfile } from "@/server/actions";
import { authMessage, PASSWORD_MISMATCH } from "./auth-form";
import { Cover } from "./cover";
import { GamePicker } from "./game-picker";
import { PasswordInput } from "./password-input";
import { report, useApp } from "./providers";
import { Avatar } from "./user";

type Profile = UserCard & { bio: string | null; location: string | null; website: string | null };

/** Recorta no centro e reduz para 256px antes de enviar. */
async function shrink(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  canvas
    .getContext("2d")!
    .drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 256, 256);
  bitmap.close();
  return canvas.toDataURL("image/webp", 0.85);
}

export function ProfileForm({ profile }: { profile: Profile }) {
  const [pending, start] = useTransition();
  const file = useRef<HTMLInputElement>(null);

  const upload = (picked: File) =>
    start(async () => {
      let data: string;
      try {
        data = await shrink(picked);
      } catch {
        toast.error("Não foi possível ler essa imagem.");
        return;
      }
      await report(saveAvatar(data), "Foto atualizada.");
    });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const text = (name: string) => String(form.get(name) ?? "");
        start(async () => {
          await report(
            updateProfile({ name: text("name"), bio: text("bio"), location: text("location"), website: text("website") }),
            "Perfil salvo.",
          );
        });
      }}
      className="space-y-4"
    >
      <div className="flex items-center gap-4">
        <Avatar user={profile} size={72} />
        <input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const picked = e.target.files?.[0];
            e.target.value = "";
            if (picked) upload(picked);
          }}
        />
        <button type="button" disabled={pending} className="btn" onClick={() => file.current?.click()}>Trocar foto</button>
        {profile.image && (
          <button
            type="button"
            disabled={pending}
            className="text-sm text-mute hover:text-red"
            onClick={() => start(async () => void (await report(saveAvatar(null), "Foto removida.")))}
          >
            Remover
          </button>
        )}
      </div>
      <div>
        <label htmlFor="p-name" className="label">Nome</label>
        <input id="p-name" name="name" required maxLength={50} defaultValue={profile.name} className="field" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="p-location" className="label">Local</label>
          <input id="p-location" name="location" maxLength={60} defaultValue={profile.location ?? ""} className="field" />
        </div>
        <div>
          <label htmlFor="p-website" className="label">Site</label>
          <input id="p-website" name="website" type="url" maxLength={200} placeholder="https://" defaultValue={profile.website ?? ""} className="field" />
        </div>
      </div>
      <div>
        <label htmlFor="p-bio" className="label">Bio</label>
        <textarea id="p-bio" name="bio" rows={4} maxLength={500} defaultValue={profile.bio ?? ""} className="field" />
      </div>
      <button type="submit" disabled={pending} className="btn btn-green">{pending ? "Salvando…" : "Salvar perfil"}</button>
    </form>
  );
}

export function FavoritesEditor({ initial }: { initial: GameCard[] }) {
  const { reload } = useApp();
  const [games, setGames] = useState(initial);
  const [pending, start] = useTransition();

  const change = (next: GameCard[]) => {
    const previous = games;
    setGames(next);
    start(async () => {
      if (await report(setFavorites(next.map((g) => g.id)))) void reload();
      else setGames(previous);
    });
  };

  return (
    <div>
      <ul className="grid max-w-md grid-cols-4 gap-2.5">
        {Array.from({ length: MAX_FAVORITES }, (_, i) => {
          const game = games[i];
          if (!game) return <li key={`vazio-${i}`} className="aspect-2/3 rounded-[4px] border border-dashed border-line" />;
          return (
            <li key={game.id} className="relative">
              <Cover game={game} />
              <button
                type="button"
                aria-label={`Tirar ${game.name} dos favoritos`}
                disabled={pending}
                onClick={() => change(games.filter((g) => g.id !== game.id))}
                className="absolute top-1 right-1 rounded-full bg-[#14181c] p-1 text-white"
              >
                <X className="size-3.5" />
              </button>
              {i > 0 && (
                <button
                  type="button"
                  disabled={pending}
                  className="mt-1 text-sm text-mute hover:text-ink"
                  onClick={() => change([game, ...games.filter((g) => g.id !== game.id)])}
                >
                  Pôr em 1º
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {games.length < MAX_FAVORITES && (
        <div className="mt-4 max-w-md">
          <GamePicker
            placeholder="Busque um jogo favorito"
            onPick={(game) => {
              if (!games.some((g) => g.id === game.id)) change([...games, game]);
            }}
          />
        </div>
      )}
    </div>
  );
}

export function PasswordForm({ exists }: { /** Quem entrou pelo Google pode ainda não ter senha. */ exists: boolean }) {
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const element = e.currentTarget;
    const form = new FormData(element);
    if (form.get("next") !== form.get("confirm")) {
      toast.error(PASSWORD_MISMATCH);
      return;
    }
    setBusy(true);
    if (!exists) {
      await report(createPassword(String(form.get("next"))), "Senha criada. Você já pode entrar com ela.");
      setBusy(false);
      return;
    }
    try {
      const { error } = await authClient.changePassword({
        currentPassword: String(form.get("current")),
        newPassword: String(form.get("next")),
        revokeOtherSessions: true,
      });
      if (error) toast.error(authMessage(error));
      else {
        toast.success("Senha trocada. As outras sessões foram encerradas.");
        element.reset();
      }
    } catch {
      toast.error("Sem conexão com o servidor. Tente de novo.");
    }
    setBusy(false);
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {exists && (
          <div>
            <label htmlFor="s-current" className="label">Senha atual</label>
            <PasswordInput id="s-current" name="current" required autoComplete="current-password" />
          </div>
        )}
        <div>
          <label htmlFor="s-next" className="label">Nova senha</label>
          <PasswordInput id="s-next" name="next" required minLength={8} maxLength={128} autoComplete="new-password" />
        </div>
        <div className={exists ? "sm:col-start-2" : ""}>
          <label htmlFor="s-confirm" className="label">Confirmar nova senha</label>
          <PasswordInput id="s-confirm" name="confirm" required maxLength={128} autoComplete="new-password" />
        </div>
      </div>
      <button type="submit" disabled={busy} className="btn">{exists ? (busy ? "Trocando…" : "Trocar senha") : busy ? "Criando…" : "Criar senha"}</button>
    </form>
  );
}
