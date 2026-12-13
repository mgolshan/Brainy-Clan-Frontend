import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, ApiError } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import type {
  CreateFamilyBody,
  CreateInviteBody,
  Envelope,
  Family,
  FamilyPayload,
  Invite,
  InvitePreview,
  Leaderboard,
  LeaderboardPeriod,
  MePayload,
  Member,
  MemberDevice,
  SignInCode,
  UpdateFamilyBody,
  UpdateMemberBody,
} from '@/api/types';
import { useIsAdmin } from '@/features/auth/hooks';
import { applyPendingReferral } from '@/features/billing/referral';
import { signupIntentAfterFamilyCreated } from '@/features/onboarding/signupIntent';
import { recoverFromWorldLocked } from '@/features/worlds/hooks';

/** `GET /family`: family + members. */
export function useFamily() {
  return useQuery({
    queryKey: queryKeys.family,
    queryFn: async ({ signal }) =>
      (await api.get<Envelope<FamilyPayload>>('/family', { signal })).data,
  });
}

/** `GET /family/invites` (admin only; disabled for members). */
export function useInvites() {
  const isAdmin = useIsAdmin();
  return useQuery({
    queryKey: queryKeys.invites,
    queryFn: async ({ signal }) =>
      (await api.get<Envelope<Invite[]>>('/family/invites', { signal })).data,
    enabled: isAdmin,
  });
}

/** `GET /family/leaderboard?period=` */
/**
 * Members and pending invites already in the cache (the invite form opens from the Family tab),
 * without starting a request: `undefined` when not loaded.
 */
export function useCachedRoster(): {
  members: Member[] | undefined;
  invites: Invite[] | undefined;
} {
  const client = useQueryClient();
  return {
    members: client.getQueryData<FamilyPayload>(queryKeys.family)?.members,
    invites: client.getQueryData<Invite[]>(queryKeys.invites),
  };
}

export function useLeaderboard(period: LeaderboardPeriod = 'week') {
  return useQuery({
    queryKey: queryKeys.leaderboard(period),
    queryFn: async ({ signal }) =>
      (await api.get<Envelope<Leaderboard>>(`/family/leaderboard?period=${period}`, { signal }))
        .data,
  });
}

/** `POST /families`: the caller becomes owner/admin. Refreshes `me` so routing moves on. */
export function useCreateFamily() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (body: CreateFamilyBody) =>
      (await api.post<Envelope<Family>>('/families', body)).data,
    onSuccess: async (family) => {
      // Sign-up intent: a teacher goes on to the Classroom paywall, a parent's intent is used up.
      // Before `me` changes: that switches the screen to Home, which reads the new stage.
      signupIntentAfterFamilyCreated();
      // Membership + policy (tier) changed: reload them from the source of truth.
      client.setQueryData<MePayload>(queryKeys.me, (prev) => (prev ? { ...prev, family } : prev));
      // The family exists now: send the referral code typed at sign-up (once; never throws).
      await applyPendingReferral();
      await client.invalidateQueries({ queryKey: queryKeys.me });
    },
  });
}

/**
 * `PATCH /family` (admin): name, timezone and the chat safety settings (`chat_filter`, and
 * `chat_mode` when `policy.chat.modes_allowed`, else 403 `plan_required`). The returned family is
 * put in the caches at once; `me`, the family and the chat are then re-read (the chat mode
 * changes who may post and whether the Chat tab is shown).
 */
export function useUpdateFamily() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (body: UpdateFamilyBody) =>
      (await api.patch<Envelope<Family>>('/family', body)).data,
    onSuccess: (family) => {
      client.setQueryData<FamilyPayload>(queryKeys.family, (prev) =>
        prev ? { ...prev, family: { ...prev.family, ...family } } : prev,
      );
      client.setQueryData<MePayload>(queryKeys.me, (prev) =>
        prev?.family ? { ...prev, family: { ...prev.family, ...family } } : prev,
      );
      void client.invalidateQueries({ queryKey: queryKeys.family });
      void client.invalidateQueries({ queryKey: queryKeys.me });
      void client.invalidateQueries({ queryKey: queryKeys.chat });
    },
  });
}

/** Replace a member inside the cached family payload (and `me` when it is the signed-in one). */
export function patchMemberInCache(client: ReturnType<typeof useQueryClient>, member: Member) {
  client.setQueryData<FamilyPayload>(queryKeys.family, (prev) =>
    prev ? { ...prev, members: prev.members.map((m) => (m.id === member.id ? member : m)) } : prev,
  );
  client.setQueryData<MePayload>(queryKeys.me, (prev) =>
    prev?.member?.id === member.id ? { ...prev, member } : prev,
  );
}

export function useUpdateMember(memberId: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (body: UpdateMemberBody) =>
      (await api.patch<Envelope<Member>>(`/family/members/${memberId}`, body)).data,
    onError: (error) => {
      recoverFromWorldLocked(error);
    },
    onSuccess: (member) => {
      patchMemberInCache(client, member);
      void client.invalidateQueries({ queryKey: queryKeys.family });
      void client.invalidateQueries({ queryKey: queryKeys.me });
    },
  });
}

export function useRemoveMember() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (memberId: number) => {
      await api.delete(`/family/members/${memberId}`);
      return memberId;
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: queryKeys.family }),
  });
}

export function useCreateInvite() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (body: CreateInviteBody) =>
      (await api.post<Envelope<Invite>>('/family/invites', body)).data,
    onSuccess: () => void client.invalidateQueries({ queryKey: queryKeys.invites }),
  });
}

/**
 * `GET /family/invites/preview` (admin) for a complete birth date: whether the invite needs
 * parental consent (the app never computes age bands). `null` when the backend doesn't serve the
 * endpoint (404), so the invite form falls back to the always-shown optional consent checkbox.
 */
export function useInvitePreview(birth: { year: number; month: number } | null) {
  return useQuery({
    queryKey: queryKeys.invitePreview(birth?.year ?? 0, birth?.month ?? 0),
    enabled: birth !== null,
    queryFn: async ({ signal }): Promise<InvitePreview | null> => {
      if (!birth) return null;
      try {
        const query = `birth_year=${birth.year}&birth_month=${birth.month}`;
        return (
          await api.get<Envelope<InvitePreview>>(`/family/invites/preview?${query}`, { signal })
        ).data;
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
    staleTime: 60 * 60_000,
    retry: (count, error) =>
      !(error instanceof ApiError && error.status < 500 && error.status !== 0) && count < 1,
  });
}

export function useDeleteInvite() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (inviteId: number) => {
      await api.delete(`/family/invites/${inviteId}`);
      return inviteId;
    },
    onSuccess: (inviteId) => {
      client.setQueryData<Invite[]>(queryKeys.invites, (prev) =>
        prev?.filter((i) => i.id !== inviteId),
      );
    },
  });
}

/** `POST /family/members/{member}/sign-in-codes` (admin): one-time code for a new device. */
export function useIssueSignInCode(memberId: number) {
  return useMutation({
    mutationFn: async () =>
      (await api.post<Envelope<SignInCode>>(`/family/members/${memberId}/sign-in-codes`)).data,
  });
}

/**
 * `GET /family/members/{member}/devices` (admin, or the member themself). One request per
 * screen for the whole list.
 */
export function useMemberDevices(memberId: number | undefined) {
  return useQuery({
    queryKey: queryKeys.memberDevices(memberId ?? 0),
    queryFn: async ({ signal }) =>
      (await api.get<Envelope<MemberDevice[]>>(`/family/members/${memberId}/devices`, { signal }))
        .data,
    enabled: memberId !== undefined,
  });
}

/** `DELETE /family/members/{member}/devices/{device}`: signs that device out. */
export function useSignOutDevice(memberId: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (deviceId: number) => {
      await api.delete(`/family/members/${memberId}/devices/${deviceId}`);
      return deviceId;
    },
    onSuccess: (deviceId) => {
      client.setQueryData<MemberDevice[]>(queryKeys.memberDevices(memberId), (prev) =>
        prev?.filter((d) => d.id !== deviceId),
      );
    },
  });
}
