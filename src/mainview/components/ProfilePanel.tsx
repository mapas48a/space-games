import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { Check, ImagePlus, Palette, Plus, Trash2, User, X } from "lucide-react";
import type { Profile } from "../../shared/rpc";
import { rpc } from "../rpc";
import { ProfileHero } from "./ProfileHero";

const colorPresets = ["#2f6f4f", "#3c5689", "#6d3f70", "#81472c", "#414141"];

type SwatchStyle = CSSProperties & { "--swatch": string };

function swatchStyle(preset: string): SwatchStyle {
  return { "--swatch": preset, backgroundColor: preset };
}

export function ProfilePanel({
  isOpen,
  onClose,
  profiles,
  activeProfile,
  avatar,
  background,
  gameCount,
  onSwitch,
  onCreate,
  onDelete,
  onSaveBackground,
}: {
  isOpen: boolean;
  onClose: () => void;
  profiles: Profile[];
  activeProfile: Profile | null;
  avatar: string | null;
  background: string | null;
  gameCount: number;
  onSwitch: (id: string) => Promise<void>;
  onCreate: (name: string, avatarPath?: string | null) => Promise<Profile>;
  onDelete: (id: string) => Promise<void>;
  onSaveBackground: (id: string, backgroundPath: string | null, backgroundColor: string | null) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const loadedAvatars = useRef(new Set<string>());
  const [mode, setMode] = useState<"list" | "create">("list");
  const [name, setName] = useState("");
  const [avatarPath, setAvatarPath] = useState<string | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [color, setColor] = useState(activeProfile?.backgroundColor ?? colorPresets[0]);
  const [imagePath, setImagePath] = useState<string | null>(activeProfile?.backgroundPath ?? null);
  const [imagePreview, setImagePreview] = useState<string | null>(background);
  const [avatarMap, setAvatarMap] = useState<Record<string, string | null>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isOpen) {
      setMode("list");
      setError("");
      if (!dialog.current?.open) dialog.current?.showModal();
    } else if (dialog.current?.open) {
      dialog.current.close();
    }
  }, [isOpen]);

  useEffect(() => {
    setColor(activeProfile?.backgroundColor ?? colorPresets[0]);
    setImagePath(activeProfile?.backgroundPath ?? null);
    setImagePreview(background);
  }, [activeProfile?.id, activeProfile?.backgroundColor, activeProfile?.backgroundPath, background]);

  useEffect(() => {
    let active = true;
    for (const profile of profiles) {
      if (profile.avatarPath && !loadedAvatars.current.has(profile.id)) {
        loadedAvatars.current.add(profile.id);
        void rpc.request.getProfileAvatar({ id: profile.id }).then((data) => {
          if (active) setAvatarMap((previous) => ({ ...previous, [profile.id]: data }));
        });
      }
    }
    return () => {
      active = false;
    };
  }, [profiles]);

  async function handleChooseAvatar() {
    try {
      const selected = await rpc.request.chooseImage({});
      if (selected) {
        setAvatarPath(selected);
        setAvatarPreview(await rpc.request.previewImage({ path: selected }));
      }
    } catch {
      setError("No se pudo seleccionar la imagen del perfil.");
    }
  }

  async function handleChooseBackground() {
    try {
      const selected = await rpc.request.chooseImage({});
      if (selected) {
        setImagePath(selected);
        setImagePreview(await rpc.request.previewImage({ path: selected }));
      }
    } catch {
      setError("No se pudo seleccionar la imagen de fondo.");
    }
  }

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setError("");
    try {
      await onCreate(name.trim(), avatarPath);
      setName("");
      setAvatarPath(null);
      setAvatarPreview(null);
      setMode("list");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveBackground() {
    if (!activeProfile) return;
    setBusy(true);
    setError("");
    try {
      await onSaveBackground(activeProfile.id, imagePath, color);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  const previewProfile = activeProfile ? { ...activeProfile, backgroundColor: color, backgroundPath: imagePath } : null;

  return (
    <dialog
      ref={dialog}
      aria-label="Panel de perfiles"
      onClick={(event) => {
        if (event.target === dialog.current) onClose();
      }}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="profile-panel"
    >
      <header className="profile-panel__header">
        <h2 className="profile-panel__title"><Palette size={19} aria-hidden="true" /> Tu perfil</h2>
        <button type="button" autoFocus onClick={onClose} className="profile-panel__close" aria-label="Cerrar panel">
          <X size={18} aria-hidden="true" />
        </button>
      </header>

      <div className="profile-panel__body">
        <ProfileHero profile={previewProfile} avatar={avatar} background={imagePreview} gameCount={gameCount} preview />
        {!activeProfile ? <p className="profile-panel__hint">Crea un perfil para personalizar tu biblioteca.</p> : <div className="profile-panel__section">
          <h3 className="profile-panel__subtitle">Fondo del perfil</h3>
          <div className="profile-panel__swatches" role="group" aria-label="Colores de fondo">
            {colorPresets.map((preset) => (
              <button
                key={preset}
                type="button"
                aria-label={`Color ${preset}`}
                aria-pressed={color.toLowerCase() === preset}
                className={`profile-panel__swatch ${color.toLowerCase() === preset ? "is-selected" : ""}`}
                style={swatchStyle(preset)}
                onClick={() => setColor(preset)}
              >
                {color.toLowerCase() === preset && <Check size={15} aria-hidden="true" />}
              </button>
            ))}
            <label className="profile-panel__custom-color" title="Color personalizado">
              <span className="sr-only">Color personalizado</span>
              <input type="color" value={color} aria-label="Color personalizado" onChange={(event) => setColor(event.target.value)} />
            </label>
          </div>
          <div className="profile-panel__image-row">
            <button type="button" onClick={() => void handleChooseBackground()} className="profile-panel__button">
              <ImagePlus size={16} aria-hidden="true" /> {imagePath ? "Cambiar imagen" : "Elegir imagen"}
            </button>
            {imagePath && <button type="button" onClick={() => { setImagePath(null); setImagePreview(null); }} className="profile-panel__button profile-panel__button--quiet">Quitar imagen</button>}
          </div>
          <button type="button" disabled={busy} onClick={() => void handleSaveBackground()} className="profile-panel__save">Guardar fondo</button>
        </div>}

        {mode === "list" ? (
          <div className="profile-panel__section">
            <h3 className="profile-panel__subtitle">Jugadores</h3>
            <div className="profile-panel__list">
              {profiles.map((profile) => {
                const isActive = activeProfile?.id === profile.id;
                return (
                  <div key={profile.id} className={`profile-panel__player ${isActive ? "is-active" : ""}`}>
                    <button type="button" disabled={isActive} onClick={() => void onSwitch(profile.id)} className="profile-panel__player-select">
                      <span className="profile-panel__player-avatar">
                        {avatarMap[profile.id] ? <img src={avatarMap[profile.id] ?? ""} alt="" /> : <User size={17} aria-hidden="true" />}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-left">{profile.name}</span>
                      {isActive && <span className="profile-panel__badge">ACTIVO</span>}
                    </button>
                    {profiles.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Eliminar ${profile.name}`}
                        onClick={() => {
                          if (window.confirm(`¿Eliminar el perfil "${profile.name}"?`)) void onDelete(profile.id);
                        }}
                        className="profile-panel__delete"
                      >
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            <button type="button" onClick={() => setMode("create")} className="profile-panel__button"><Plus size={16} aria-hidden="true" /> Nuevo perfil</button>
          </div>
        ) : (
          <form onSubmit={(event) => void handleCreate(event)} className="profile-panel__section profile-panel__form">
            <h3 className="profile-panel__subtitle">Nuevo perfil</h3>
            <label className="profile-panel__label" htmlFor="profile-name">Nombre</label>
            <input id="profile-name" type="text" required autoFocus value={name} onChange={(event) => setName(event.target.value)} placeholder="Ej. Alex" className="profile-panel__input" />
            <button type="button" onClick={() => void handleChooseAvatar()} className="profile-panel__button">
              <ImagePlus size={16} aria-hidden="true" /> {avatarPreview ? "Cambiar foto" : "Seleccionar foto"}
            </button>
            {avatarPreview && <img src={avatarPreview} alt="Foto del nuevo perfil" className="profile-panel__avatar-preview" />}
            <div className="profile-panel__actions">
              <button type="button" onClick={() => setMode("list")} className="profile-panel__button">Volver</button>
              <button type="submit" disabled={busy || !name.trim()} className="profile-panel__save">Guardar perfil</button>
            </div>
          </form>
        )}

        {error && <p className="profile-panel__error" role="alert">{error}</p>}
      </div>
    </dialog>
  );
}
