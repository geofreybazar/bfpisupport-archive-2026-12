import { useQuery } from '@tanstack/react-query';
import type { HandlingType, TicketDetailRequester } from '@isupport/shared';
import { http } from '@/service/http';

export interface CategoryOption {
  id: number;
  name: string;
  description: string;
  handlingType: HandlingType;
  descriptionPrompt: string;
  isComplaint: boolean;
}

export interface SystemOption {
  id: number;
  name: string;
  description: string;
}

const day = 24 * 60 * 60_000;

export const useCategories = () =>
  useQuery({
    queryKey: ['catalog', 'categories'],
    queryFn: async () => (await http.get<CategoryOption[]>('/catalog/categories')).data,
    staleTime: day,
  });

export const useSystems = () =>
  useQuery({
    queryKey: ['catalog', 'systems'],
    queryFn: async () => (await http.get<SystemOption[]>('/catalog/systems')).data,
    staleTime: day,
  });

export const ticketKey = (ref: string) => ['tickets', ref] as const;

export const useTicket = (ref: string) =>
  useQuery({
    queryKey: ticketKey(ref),
    queryFn: async () => (await http.get<TicketDetailRequester>(`/tickets/${ref}`)).data,
  });

/** The staff projection of GET /tickets/:ref (backend toStaffDetail). */
export interface StaffTicket extends TicketDetailRequester {
  view: 'staff';
  team: { id: number; name: string; leadUserId: string | null } | null;
  assignee: { id: string; name: string } | null;
  requester: { id: string; name: string; office: string };
  office: { name: string };
  needsTriage: boolean;
  needsReassignment: boolean;
}

export const isStaffView = (t: TicketDetailRequester | StaffTicket): t is StaffTicket =>
  'view' in t && t.view === 'staff';
