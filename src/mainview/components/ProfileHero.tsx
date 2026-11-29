import type { CSSProperties } from "react";
import { User } from "lucide-react";
import type { Profile } from "../../shared/rpc";

type HeroStyle = CSSProperties & { "--hero-color": string };

export function ProfileHero({
  profile,
  avatar,
  background,
  gameCount,
  onEdit,
  preview = false,
}: {
  profile: Profile | null;
  avatar: string | null;
  background: string | null;
  gameCount: number;
  onEdit?: () => void;
  preview?: boolean;
}) {
  const color = profile?.backgroundColor ?? "#2f6f4f";
  const style: HeroStyle = {
    "--hero-color": color,
    ...(background ? { backgroundImage: `linear-gradient(90deg, rgb(8 8 8 / 0.86), rgb(8 8 8 / 0.35)), url("${background}")` } : {}),
  };

  return (
    <section
      className={`profile-hero ${preview ? "profile-hero--preview" : ""} ${background ? "profile-hero--image" : "profile-hero--color"}`}
      style={style}
      aria-label={preview ? "Vista previa del perfil" : "Perfil activo"}
    >
      <div className="profile-hero__identity">
        <div className="profile-hero__avatar">
          {avatar ? <img src={avatar} alt="" /> : <User size={34} aria-hidden="true" />}
        </div>
        <div className="min-w-0">
          <p className="profile-hero__eyebrow">{preview ? "Vista previa" : "Perfil activo"}</p>
          <h2 className="profile-hero__name">{profile?.name ?? "Jugador"}</h2>
          <p className="profile-hero__meta">{gameCount} {gameCount === 1 ? "juego" : "juegos"} en tu biblioteca</p>
        </div>
      </div>
      {onEdit && (
        <button type="button" className="profile-hero__edit" onClick={onEdit}>
          Personalizar fondo
        </button>
      )}
    </section>
  );
}
