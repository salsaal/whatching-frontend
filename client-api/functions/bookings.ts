import api from "../axiosInstance";
import { BOOKING_ENDPOINTS } from "../endpoints";
import type {
  BookingAvailabilityResponse,
  BookingResponse,
  BookingStatus,
  BookingsResponse,
  NewBooking
} from "../types/bookings.type";

/** Bookings from one date to another (YYYY-MM-DD, up to 62 days). */
export const listBookings = async (params: {
  from: string;
  to: string;
  formId?: string;
  status?: BookingStatus;
}): Promise<BookingsResponse> => {
  const res = await api.get<BookingsResponse>(BOOKING_ENDPOINTS.LIST, {
    params
  });
  return res.data;
};

/** Free times on a date, for Add booking. */
export const getBookingAvailability = async (params: {
  formId: string;
  date: string;
  serviceId?: string;
}): Promise<BookingAvailabilityResponse> => {
  const res = await api.get<BookingAvailabilityResponse>(
    BOOKING_ENDPOINTS.AVAILABILITY,
    { params }
  );
  return res.data;
};

/** 409: the time was just taken; refresh the times. */
export const createBooking = async (
  payload: NewBooking
): Promise<BookingResponse> => {
  const res = await api.post<BookingResponse>(BOOKING_ENDPOINTS.LIST, payload);
  return res.data;
};

/** Restoring a cancelled booking answers 409 when its time is gone. */
export const updateBooking = async (
  bookingId: string,
  payload: { status?: BookingStatus; note?: string }
): Promise<BookingResponse> => {
  const res = await api.patch<BookingResponse>(
    BOOKING_ENDPOINTS.BY_ID(bookingId),
    payload
  );
  return res.data;
};
