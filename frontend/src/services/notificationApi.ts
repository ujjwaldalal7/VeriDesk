import api from "./api";

export interface AppNotification {
  id: string;
  title: string;
  body: string | null;
  link: string | null;
  kind: string;
  readAt: string | null;
  createdAt: string;
}

export const getNotifications = async () =>
  (
    await api.get<{ data: { items: AppNotification[]; unread: number } }>(
      "/notifications"
    )
  ).data.data;

export const markNotificationRead = async (id: string) =>
  api.post(`/notifications/${id}/read`);

export const markAllNotificationsRead = async () =>
  api.post("/notifications/read-all");
