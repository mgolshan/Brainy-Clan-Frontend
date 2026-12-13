import { api } from '@/api/client';
import type {
  AuthPayload,
  CreatedSharedDevice,
  CreateSharedDeviceBody,
  Envelope,
  Member,
  RenameSharedDeviceBody,
  SetMemberPinBody,
  SetupPinBody,
  SharedDevice,
  SharedDevicePicker,
  SwitchProfileBody,
  UpdateMyPinBody,
} from '@/api/types';

/**
 * Shared devices and profile PINs (API.md, contract 2026-12-12). The `/shared-device*` calls go
 * with the device key and without the bearer token (`apiRequest` adds the header).
 */

/** `GET /shared-device` (device key): the "Who's playing?" picker. */
export async function fetchPicker(signal?: AbortSignal): Promise<SharedDevicePicker> {
  return (await api.get<Envelope<SharedDevicePicker>>('/shared-device', { signal })).data;
}

/** `POST /shared-device/switch` (device key) → AuthPayload for the chosen member. */
export async function postSwitch(body: SwitchProfileBody): Promise<AuthPayload> {
  return (await api.post<Envelope<AuthPayload>>('/shared-device/switch', body)).data;
}

/** `POST /shared-device/setup-pin` (device key): a Classroom student's first PIN, teacher's PIN. */
export async function postSetupPin(body: SetupPinBody): Promise<AuthPayload> {
  return (await api.post<Envelope<AuthPayload>>('/shared-device/setup-pin', body)).data;
}

/** `PUT /me/pin`: set or change my own PIN. */
export async function putMyPin(body: UpdateMyPinBody): Promise<Member> {
  return (await api.put<Envelope<Member>>('/me/pin', body)).data;
}

/** `PUT /family/members/{member}/pin` (admin): a family-plan child's or teen's PIN. */
export async function putMemberPin(memberId: number, body: SetMemberPinBody): Promise<Member> {
  return (await api.put<Envelope<Member>>(`/family/members/${memberId}/pin`, body)).data;
}

/** `DELETE /family/members/{member}/pin` (admin): clear a member's PIN and its lockout. */
export async function deleteMemberPin(memberId: number): Promise<Member> {
  return (await api.delete<Envelope<Member>>(`/family/members/${memberId}/pin`)).data;
}

/** `GET /family/shared-devices` (admin). */
export async function fetchSharedDevices(signal?: AbortSignal): Promise<SharedDevice[]> {
  return (await api.get<Envelope<SharedDevice[]>>('/family/shared-devices', { signal })).data;
}

/** `POST /family/shared-devices` (adult admin): turn this device into a shared device. */
export async function postSharedDevice(body: CreateSharedDeviceBody): Promise<CreatedSharedDevice> {
  return (await api.post<Envelope<CreatedSharedDevice>>('/family/shared-devices', body)).data;
}

/** `PATCH /family/shared-devices/{id}` (admin). */
export async function patchSharedDevice(
  id: number,
  body: RenameSharedDeviceBody,
): Promise<SharedDevice> {
  return (await api.patch<Envelope<SharedDevice>>(`/family/shared-devices/${id}`, body)).data;
}

/** `DELETE /family/shared-devices/{id}` (admin): turn it off (its key and tokens stop working). */
export async function deleteSharedDevice(id: number): Promise<void> {
  await api.delete<void>(`/family/shared-devices/${id}`);
}
