import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/api/queryKeys';
import type {
  AuthPayload,
  CreateSharedDeviceBody,
  MePayload,
  Member,
  PickerProfile,
  SetMemberPinBody,
  SetupPinBody,
  SharedDevice,
  SwitchProfileBody,
  UpdateMyPinBody,
} from '@/api/types';
import { resetMemberState } from '@/features/app/resetMemberState';
import { storeAuthPayload, useIsAdmin, useMe, useSignOut } from '@/features/auth/hooks';
import { patchMemberInCache } from '@/features/family/hooks';
import { unregisterPushToken } from '@/features/notifications/push';
import { flushAnswerQueue } from '@/features/play/answerQueue';
import {
  deleteMemberPin,
  deleteSharedDevice,
  fetchPicker,
  fetchSharedDevices,
  patchSharedDevice,
  postSetupPin,
  postSharedDevice,
  postSwitch,
  putMemberPin,
  putMyPin,
} from '@/features/sharedDevice/api';
import { useSession } from '@/store/session';
import { useSharedDevice } from '@/store/sharedDevice';

/** This device's shared-device key (null on a personal device). */
export function useSharedDeviceKey(): string | null {
  return useSharedDevice((s) => s.key);
}

/**
 * True when the signed-in member is on this shared device: the device key is stored and `me`
 * says the token is bound to a shared device.
 */
export function useOnSharedDevice(): boolean {
  const key = useSharedDeviceKey();
  const sharedDevice = useMe().data?.shared_device;
  return !!key && !!sharedDevice;
}

/** A Classroom says "Class device", every other plan "Family device". */
export type DeviceNoun = 'family' | 'class';
export function deviceNoun(tier: string | null | undefined): DeviceNoun {
  return tier === 'classroom' ? 'class' : 'family';
}

/**
 * `GET /shared-device`: the picker. Only while the key is stored and no member is signed in. A
 * 401 `shared_device_invalid` forgets the key (in `apiRequest`), which leaves the picker.
 */
export function usePicker() {
  const key = useSharedDeviceKey();
  const token = useSession((s) => s.token);
  return useQuery({
    queryKey: queryKeys.sharedDevicePicker,
    queryFn: ({ signal }) => fetchPicker(signal),
    enabled: !!key && !token,
    staleTime: 0,
  });
}

/**
 * Switch completely to a member: forget everything of the previous one first (cache, stores,
 * drafts, push registration), show "Loading Sam's world…" and store the new token. Exported for
 * tests.
 */
export function beginSwitch(
  client: QueryClient,
  payload: AuthPayload,
  profile: Pick<PickerProfile, 'member_id' | 'nickname' | 'avatar' | 'theme'>,
): void {
  resetMemberState(client);
  useSharedDevice.getState().setSwitchingTo({
    memberId: profile.member_id,
    nickname: profile.nickname,
    avatar: profile.avatar,
    theme: profile.theme,
  });
  storeAuthPayload(payload, false);
}

export interface SwitchInput {
  profile: PickerProfile;
  pin?: string;
  unlockMemberId?: number;
}

/** `POST /shared-device/switch`: open profile, own PIN, or a parent's PIN (`unlock_member_id`). */
export function useSwitchProfile() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ profile, pin, unlockMemberId }: SwitchInput) => {
      const body: SwitchProfileBody = {
        member_id: profile.member_id,
        ...(pin !== undefined ? { pin } : {}),
        ...(unlockMemberId !== undefined ? { unlock_member_id: unlockMemberId } : {}),
      };
      return postSwitch(body);
    },
    onSuccess: (payload, { profile }) => beginSwitch(client, payload, profile),
    onError: () => void client.invalidateQueries({ queryKey: queryKeys.sharedDevicePicker }),
  });
}

export interface SetupPinInput {
  profile: PickerProfile;
  teacherId: number;
  teacherPin: string;
  pin: string;
}

/** `POST /shared-device/setup-pin`: teacher's PIN + the student's new PIN, then signs them in. */
export function useSetupPin() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ profile, teacherId, teacherPin, pin }: SetupPinInput) => {
      const body: SetupPinBody = {
        member_id: profile.member_id,
        unlock_member_id: teacherId,
        unlock_pin: teacherPin,
        pin,
        pin_confirmation: pin,
      };
      return postSetupPin(body);
    },
    onSuccess: (payload, { profile }) => beginSwitch(client, payload, profile),
  });
}

/** Best effort, never longer than `ms`. */
async function within(promise: Promise<unknown>, ms: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    promise.catch(() => undefined),
    new Promise<void>((resolve) => {
      timer = setTimeout(resolve, ms);
    }),
  ]);
  clearTimeout(timer);
}

/**
 * "Switch player" (and auto-lock): send answers still waiting (best effort, short), then sign
 * this member out (`POST /auth/logout` revokes only their token); the picker shows again.
 */
export function useSwitchPlayer() {
  const signOut = useSignOut();
  return {
    isPending: signOut.isPending,
    switchPlayer: () => {
      if (signOut.isPending) return;
      void within(flushAnswerQueue(), 3_000).then(() => signOut.mutate());
    },
  };
}

/** Puts `shared_device` into the cached `me`. */
function setMeSharedDevice(client: QueryClient, sharedDevice: SharedDevice | null) {
  client.setQueryData<MePayload>(queryKeys.me, (prev) =>
    prev ? { ...prev, shared_device: sharedDevice } : prev,
  );
}

/** `PUT /me/pin`: set or change my PIN (no `current_pin` with a fresh token or no PIN yet). */
export function useUpdateMyPin() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateMyPinBody) => putMyPin(body),
    onSuccess: (member: Member) => patchMemberInCache(client, member),
  });
}

/** `PUT /family/members/{member}/pin` (admin). */
export function useSetMemberPin(memberId: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: SetMemberPinBody) => putMemberPin(memberId, body),
    onSuccess: (member: Member) => patchMemberInCache(client, member),
  });
}

/** `DELETE /family/members/{member}/pin` (admin). */
export function useClearMemberPin(memberId: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => deleteMemberPin(memberId),
    onSuccess: (member: Member) => patchMemberInCache(client, member),
  });
}

/** `GET /family/shared-devices` (admins only). */
export function useSharedDevices() {
  const isAdmin = useIsAdmin();
  return useQuery({
    queryKey: queryKeys.sharedDevices,
    queryFn: ({ signal }) => fetchSharedDevices(signal),
    enabled: isAdmin,
  });
}

/**
 * `POST /family/shared-devices`: turn this device into a shared device. Stores the key (shown
 * only once) and binds the cached `me` to the new device; the admin stays signed in.
 */
export function useTurnOnSharedDevice() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateSharedDeviceBody) => postSharedDevice(body),
    onSuccess: ({ shared_device, device_key }) => {
      useSharedDevice.getState().setKey(device_key);
      setMeSharedDevice(client, shared_device);
      void client.invalidateQueries({ queryKey: queryKeys.sharedDevices });
      void client.invalidateQueries({ queryKey: queryKeys.me });
    },
  });
}

/** `PATCH /family/shared-devices/{id}`. */
export function useRenameSharedDevice() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, name }: { id: number; name: string }) => patchSharedDevice(id, { name }),
    onSuccess: (device) => {
      client.setQueryData<SharedDevice[]>(queryKeys.sharedDevices, (prev) =>
        prev?.map((d) => (d.id === device.id ? device : d)),
      );
      const current = client.getQueryData<MePayload>(queryKeys.me)?.shared_device;
      if (current?.id === device.id) setMeSharedDevice(client, device);
    },
  });
}

/**
 * `DELETE /family/shared-devices/{id}`: turn a shared device off. When it is this device, its
 * key and the admin's token here stop working: forget the key and sign out locally (the app
 * goes to the welcome screen).
 */
export function useTurnOffSharedDevice() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      const thisDevice = client.getQueryData<MePayload>(queryKeys.me)?.shared_device?.id === id;
      // While the token still works (best effort, never throws).
      if (thisDevice) await unregisterPushToken();
      await deleteSharedDevice(id);
      return { id, thisDevice };
    },
    onSuccess: ({ id, thisDevice }) => {
      if (thisDevice) {
        useSharedDevice.getState().forget();
        useSession.getState().clear();
        return;
      }
      client.setQueryData<SharedDevice[]>(queryKeys.sharedDevices, (prev) =>
        prev?.filter((d) => d.id !== id),
      );
    },
  });
}
