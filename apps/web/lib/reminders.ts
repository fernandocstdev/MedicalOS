/** `GET /clinic/reminders` */
export interface ReminderSettings {
  enabled:     boolean;
  hoursBefore: number;
  /** El servidor puede enviar correos */
  available:   boolean;
}
