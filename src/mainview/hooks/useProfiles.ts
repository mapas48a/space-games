import { useCallback, useEffect, useState } from "react";
import type { Profile } from "../../shared/rpc";
import { rpc } from "../rpc";

export function useProfiles() {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [activeProfile, setActiveProfileState] = useState<Profile | null>(null);
  const [avatar, setAvatar] = useState<string | null>(null);
  const [background, setBackground] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const [list, current] = await Promise.all([
        rpc.request.listProfiles({}),
        rpc.request.getActiveProfile({}),
      ]);
      setProfiles(list);
      setActiveProfileState(current);
      if (current?.id) {
        const [img, hero] = await Promise.all([
          rpc.request.getProfileAvatar({ id: current.id }),
          rpc.request.getProfileBackground({ id: current.id }),
        ]);
        setAvatar(img);
        setBackground(hero);
      } else {
        setAvatar(null);
        setBackground(null);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const switchProfile = async (id: string) => {
    try {
      const active = await rpc.request.setActiveProfile({ id });
      setActiveProfileState(active);
      const [img, hero] = await Promise.all([
        rpc.request.getProfileAvatar({ id: active.id }),
        rpc.request.getProfileBackground({ id: active.id }),
      ]);
      setAvatar(img);
      setBackground(hero);
      await refresh();
    } catch (err) {
      console.error("Error switching profile:", err);
    }
  };

  const createProfile = async (name: string, avatarPath?: string | null) => {
    const created = await rpc.request.createProfile({ name, avatarPath });
    await refresh();
    return created;
  };

  const deleteProfile = async (id: string) => {
    await rpc.request.deleteProfile({ id });
    await refresh();
  };

  const updateBackground = async (id: string, backgroundPath: string | null, backgroundColor: string | null) => {
    await rpc.request.setProfileBackground({ id, backgroundPath, backgroundColor });
    await refresh();
  };

  return {
    profiles,
    activeProfile,
    avatar,
    background,
    loading,
    refresh,
    switchProfile,
    createProfile,
    deleteProfile,
    updateBackground,
  };
}
