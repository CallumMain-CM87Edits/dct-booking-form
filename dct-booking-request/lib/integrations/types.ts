import { BookingSubmissionResult } from "@/types/booking";

export interface IntegrationAdapter {
  name: "SharePoint" | "MicrosoftGraph" | "Outlook" | "Trello" | "Supabase";
  syncBooking(booking: BookingSubmissionResult): Promise<{ success: boolean; externalId?: string; error?: string }>;
}

export class MockSharePointAdapter implements IntegrationAdapter {
  name = "SharePoint" as const;
  async syncBooking(booking: BookingSubmissionResult) {
    return { success: true, externalId: `sp-list-${booking.reference}` };
  }
}

export class MockTrelloAdapter implements IntegrationAdapter {
  name = "Trello" as const;
  async syncBooking(booking: BookingSubmissionResult) {
    return { success: true, externalId: `trello-card-${booking.reference}` };
  }
}

export class MockMicrosoftGraphCalendarAdapter implements IntegrationAdapter {
  name = "Outlook" as const;
  async syncBooking(booking: BookingSubmissionResult) {
    return { success: true, externalId: `graph-event-${booking.reference}` };
  }
}

export class MockSupabaseAdapter implements IntegrationAdapter {
  name = "Supabase" as const;
  async syncBooking(booking: BookingSubmissionResult) {
    return { success: true, externalId: `pg-row-${booking.reference}` };
  }
}
