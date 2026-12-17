import calendar from "@/data/exam-calendar.json";
import { validateCalendar } from "./exam-calendar";
export const reviewedCalendar = validateCalendar(calendar);
