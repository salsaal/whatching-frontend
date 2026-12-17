import { ChevronDown, Plus, X } from "lucide-react";
import { useId, useMemo, useState } from "react";

import type {
  BookingSettings,
  OpeningRange,
  Weekday
} from "@/client-api/types/bookings.type";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  BOOKING_LIMITS,
  dayText,
  newServiceId,
  nextRange,
  NOTICE_CHOICES,
  noticeLabel,
  REMINDER_CHOICES,
  WEEKDAYS
} from "@/lib/bookings";
import { timezoneOptions } from "@/lib/timezones";
import { cn } from "@/lib/utils";

function Panel({
  title,
  description,
  children
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-4 rounded-lg border bg-white p-4 shadow-xs sm:p-5">
      <div>
        <h2 className="font-semibold">{title}</h2>
        {description && (
          <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {children}
    </section>
  );
}

/** A whole number box; empty reads as "not a number" so checks catch it. */
function NumberInput({
  label,
  value,
  onChange,
  min,
  max,
  hint,
  suffix,
  disabled,
  className
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  hint?: string;
  suffix?: string;
  disabled?: boolean;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      <div className="flex items-center gap-2">
        <Input
          id={id}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          value={Number.isFinite(value) ? value : ""}
          disabled={disabled}
          className="w-24"
          onChange={(event) =>
            onChange(
              event.target.value === ""
                ? Number.NaN
                : Number(event.target.value)
            )
          }
        />
        {suffix && (
          <span className="text-sm text-muted-foreground">{suffix}</span>
        )}
      </div>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function DayHours({
  label,
  ranges,
  disabled,
  onChange
}: {
  label: string;
  ranges: OpeningRange[];
  disabled?: boolean;
  onChange: (ranges: OpeningRange[]) => void;
}) {
  const isOpen = ranges.length > 0;
  const setRange = (index: number, patch: Partial<OpeningRange>) =>
    onChange(
      ranges.map((range, at) => (at === index ? { ...range, ...patch } : range))
    );
  return (
    <div className="flex flex-col gap-2 border-b py-2.5 last:border-b-0 sm:flex-row sm:items-start">
      <div className="flex w-36 shrink-0 items-center gap-3 sm:h-11">
        <Switch
          checked={isOpen}
          disabled={disabled}
          aria-label={`Open on ${label}`}
          onCheckedChange={(open) =>
            onChange(open ? [{ from: "10:00", to: "18:00" }] : [])
          }
        />
        <span className="text-sm font-medium">{label}</span>
      </div>
      {isOpen ? (
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {ranges.map((range, index) => (
            <div key={index} className="flex items-center gap-2">
              <Input
                type="time"
                aria-label={`${label} opens`}
                value={range.from}
                disabled={disabled}
                className="w-32"
                onChange={(event) =>
                  setRange(index, { from: event.target.value })
                }
              />
              <span className="text-sm text-muted-foreground">to</span>
              <Input
                type="time"
                aria-label={`${label} closes`}
                value={range.to}
                disabled={disabled}
                className="w-32"
                onChange={(event) =>
                  setRange(index, { to: event.target.value })
                }
              />
              {!disabled && ranges.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-8 text-muted-foreground"
                  aria-label={`Remove ${label} hours ${index + 1}`}
                  onClick={() =>
                    onChange(ranges.filter((_, at) => at !== index))
                  }
                >
                  <X className="size-4" />
                </Button>
              )}
              {!disabled &&
                index === ranges.length - 1 &&
                ranges.length < BOOKING_LIMITS.rangesPerDay && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 px-2 text-muted-foreground"
                    aria-label={`Add more hours on ${label}`}
                    title="Add more hours, like after a lunch break"
                    onClick={() => onChange([...ranges, nextRange(ranges)])}
                  >
                    <Plus className="size-4" />
                    <span className="hidden sm:inline">Hours</span>
                  </Button>
                )}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground sm:leading-[2.75rem]">
          Closed
        </p>
      )}
    </div>
  );
}

/**
 * A booking form's settings: opening hours and services (or tables) up
 * front, the rest under More settings.
 */
export function BookingSettingsEditor({
  settings,
  disabled,
  onChange
}: {
  settings: BookingSettings;
  disabled?: boolean;
  onChange: (settings: BookingSettings) => void;
}) {
  const [showMore, setShowMore] = useState(false);
  const [closedDate, setClosedDate] = useState("");
  const isTable = settings.mode === "table";
  const update = (patch: Partial<BookingSettings>) =>
    onChange({ ...settings, ...patch });
  const zoneOptions = useMemo(
    () => timezoneOptions(settings.timezone),
    [settings.timezone]
  );
  const setDay = (day: Weekday, ranges: OpeningRange[]) =>
    update({ hours: { ...settings.hours, [day]: ranges } });

  const noticeChoices = NOTICE_CHOICES.some(
    (choice) => choice.minutes === settings.minNoticeMinutes
  )
    ? NOTICE_CHOICES
    : [
        ...NOTICE_CHOICES,
        {
          minutes: settings.minNoticeMinutes,
          label: noticeLabel(settings.minNoticeMinutes)
        }
      ];

  return (
    <>
      <Panel
        title="Opening hours"
        description="Customers only see free times inside these hours."
      >
        <div>
          {WEEKDAYS.map(({ day, label }) => (
            <DayHours
              key={day}
              label={label}
              ranges={settings.hours[day] || []}
              disabled={disabled}
              onChange={(ranges) => setDay(day, ranges)}
            />
          ))}
        </div>
        <div className="mt-4 space-y-1.5 border-t pt-4">
          <Label>Time zone</Label>
          <Select
            value={settings.timezone}
            disabled={disabled}
            onValueChange={(timezone) => update({ timezone })}
          >
            <SelectTrigger className="w-full sm:w-72" aria-label="Time zone">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {zoneOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            The hours above, and the times customers see, are in this zone.
          </p>
        </div>
      </Panel>

      <Panel
        title={isTable ? "Tables" : "Services"}
        description={
          isTable
            ? "Customers pick how many of them. A time stays free while a table is."
            : "What customers can book, and how long each takes."
        }
      >
        {isTable ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <NumberInput
              label="How many tables"
              value={settings.capacity}
              min={BOOKING_LIMITS.capacity.min}
              max={BOOKING_LIMITS.capacity.max}
              hint="Bookings at the same time, at most."
              disabled={disabled}
              onChange={(capacity) => update({ capacity })}
            />
            <NumberInput
              label="Largest party"
              value={settings.maxPartySize}
              min={BOOKING_LIMITS.maxPartySize.min}
              max={BOOKING_LIMITS.maxPartySize.max}
              suffix="people"
              disabled={disabled}
              onChange={(maxPartySize) => update({ maxPartySize })}
            />
          </div>
        ) : (
          <>
            <div className="space-y-2">
              {settings.services.map((service, index) => (
                <div key={service.id} className="flex items-center gap-2">
                  <Input
                    aria-label={`Service ${index + 1} name`}
                    value={service.name}
                    placeholder="Haircut"
                    maxLength={BOOKING_LIMITS.serviceName + 10}
                    disabled={disabled}
                    className="min-w-0 flex-1"
                    onChange={(event) =>
                      update({
                        services: settings.services.map((item, at) =>
                          at === index
                            ? { ...item, name: event.target.value }
                            : item
                        )
                      })
                    }
                  />
                  <Input
                    type="number"
                    inputMode="numeric"
                    aria-label={`Service ${index + 1} minutes`}
                    value={
                      Number.isFinite(service.minutes) ? service.minutes : ""
                    }
                    min={BOOKING_LIMITS.serviceMinutes.min}
                    max={BOOKING_LIMITS.serviceMinutes.max}
                    disabled={disabled}
                    className="w-20"
                    onChange={(event) =>
                      update({
                        services: settings.services.map((item, at) =>
                          at === index
                            ? {
                                ...item,
                                minutes:
                                  event.target.value === ""
                                    ? Number.NaN
                                    : Number(event.target.value)
                              }
                            : item
                        )
                      })
                    }
                  />
                  <span className="text-sm text-muted-foreground">min</span>
                  {!disabled && settings.services.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8 text-muted-foreground"
                      aria-label={`Remove ${service.name.trim() || `service ${index + 1}`}`}
                      onClick={() =>
                        update({
                          services: settings.services.filter(
                            (_, at) => at !== index
                          )
                        })
                      }
                    >
                      <X className="size-4" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
            {!disabled &&
              settings.services.length < BOOKING_LIMITS.services && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    update({
                      services: [
                        ...settings.services,
                        { id: newServiceId(settings), name: "", minutes: 30 }
                      ]
                    })
                  }
                >
                  <Plus className="size-4" />
                  Add service
                </Button>
              )}
            <NumberInput
              label="How many at the same time"
              value={settings.capacity}
              min={BOOKING_LIMITS.capacity.min}
              max={BOOKING_LIMITS.capacity.max}
              hint="People who can serve at once. 1 if it's just you."
              disabled={disabled}
              onChange={(capacity) => update({ capacity })}
            />
          </>
        )}

        <div className="border-t pt-3">
          <button
            type="button"
            aria-expanded={showMore}
            className="flex cursor-pointer items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
            onClick={() => setShowMore((open) => !open)}
          >
            <ChevronDown
              className={cn("size-4 transition", showMore && "rotate-180")}
            />
            More settings
          </button>
          {showMore && (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Times every</Label>
                <Select
                  value={String(settings.stepMinutes)}
                  disabled={disabled}
                  onValueChange={(value) =>
                    update({ stepMinutes: Number(value) })
                  }
                >
                  <SelectTrigger className="w-40" aria-label="Times every">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {BOOKING_LIMITS.steps.map((step) => (
                      <SelectItem key={step} value={String(step)}>
                        {step === 60 ? "1 hour" : `${step} minutes`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  10:00, 10:30, 11:00…
                </p>
              </div>
              <div className="space-y-1.5">
                <Label>Shortest notice</Label>
                <Select
                  value={String(settings.minNoticeMinutes)}
                  disabled={disabled}
                  onValueChange={(value) =>
                    update({ minNoticeMinutes: Number(value) })
                  }
                >
                  <SelectTrigger className="w-40" aria-label="Shortest notice">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {noticeChoices.map((choice) => (
                      <SelectItem
                        key={choice.minutes}
                        value={String(choice.minutes)}
                      >
                        {choice.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  How soon before a time customers can still book it.
                </p>
              </div>
              <NumberInput
                label="Book up to"
                value={settings.daysAhead}
                min={BOOKING_LIMITS.daysAhead.min}
                max={BOOKING_LIMITS.daysAhead.max}
                suffix="days ahead"
                disabled={disabled}
                onChange={(daysAhead) => update({ daysAhead })}
              />
              {isTable && (
                <NumberInput
                  label="A table is kept for"
                  value={settings.tableMinutes}
                  min={BOOKING_LIMITS.tableMinutes.min}
                  max={BOOKING_LIMITS.tableMinutes.max}
                  suffix="minutes"
                  disabled={disabled}
                  onChange={(tableMinutes) => update({ tableMinutes })}
                />
              )}
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="closed-date">Closed on</Label>
                <p className="text-xs text-muted-foreground">
                  Holidays and days off. No times are shown on these dates.
                </p>
                {!disabled && (
                  <div className="flex items-center gap-2">
                    <Input
                      id="closed-date"
                      type="date"
                      value={closedDate}
                      className="w-44"
                      onChange={(event) => setClosedDate(event.target.value)}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={
                        !closedDate ||
                        settings.closedDates.includes(closedDate) ||
                        settings.closedDates.length >=
                          BOOKING_LIMITS.closedDates
                      }
                      onClick={() => {
                        update({
                          closedDates: [
                            ...settings.closedDates,
                            closedDate
                          ].sort()
                        });
                        setClosedDate("");
                      }}
                    >
                      Add
                    </Button>
                  </div>
                )}
                {settings.closedDates.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {settings.closedDates.map((date) => (
                      <span
                        key={date}
                        className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium"
                      >
                        {dayText(date)} {date.slice(0, 4)}
                        {!disabled && (
                          <button
                            type="button"
                            aria-label={`Remove ${date}`}
                            className="cursor-pointer text-muted-foreground hover:text-foreground"
                            onClick={() =>
                              update({
                                closedDates: settings.closedDates.filter(
                                  (item) => item !== date
                                )
                              })
                            }
                          >
                            <X className="size-3" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </Panel>

      <Panel
        title="Reminder"
        description="A WhatsApp message before each booking, with an “I can’t make it” button. Tapping it cancels the booking and frees the time."
      >
        <div
          role="radiogroup"
          aria-label="Reminder"
          className="inline-flex flex-wrap gap-1 rounded-lg bg-muted p-1"
        >
          {REMINDER_CHOICES.map((choice) => {
            const isOn = (settings.reminderHoursBefore ?? 24) === choice.hours;
            return (
              <button
                key={choice.hours}
                type="button"
                role="radio"
                aria-checked={isOn}
                disabled={disabled}
                onClick={() => update({ reminderHoursBefore: choice.hours })}
                className={cn(
                  "cursor-pointer rounded-md px-3 py-1.5 text-sm font-medium transition disabled:cursor-not-allowed",
                  isOn
                    ? "bg-white text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {choice.label}
              </button>
            );
          })}
        </div>
        <p className="text-xs text-muted-foreground">
          Bookings your team adds without a WhatsApp chat don&apos;t get one.
        </p>
      </Panel>
    </>
  );
}
