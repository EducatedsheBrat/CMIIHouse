'use client';

import { useEffect, useRef } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { buildPublicProfile, syncPublicProfile } from '../../lib/profileActions';
import { isHouseId } from '../../lib/constants';

/** Mounted once for a signed-in student: mirrors their shareable fields into the public `profiles`
 *  directory so other students can find them. Re-syncs whenever those fields change (including staff
 *  edits to house/badges/name), and skips the write when nothing changed. Renders nothing. */
export function ProfileSync() {
  const { profile } = useAuth();
  const lastJson = useRef<string | null>(null);

  // Only sorted students appear in the directory.
  const eligible = !!profile && profile.role === 'student' && profile.sorted && isHouseId(profile.houseId);

  useEffect(() => {
    if (!eligible || !profile) return;
    const json = JSON.stringify(buildPublicProfile(profile));
    if (json === lastJson.current) return;
    lastJson.current = json;
    syncPublicProfile(profile).catch(() => {
      lastJson.current = null; // let a later render retry if the write failed
    });
  }, [eligible, profile]);

  return null;
}
