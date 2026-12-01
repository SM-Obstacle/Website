import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

/**
 * The leaderboard look shared by every ranking on the site: zebra striping,
 * a sticky header, and rows that never wrap.
 */
export function Leaderboard({
  className,
  ...props
}: React.ComponentProps<typeof Table>) {
  return (
    <Table
      // The container `Table` wraps itself in scrolls sideways, which makes it
      // the scrollport the sticky head would stick to — and it is as tall as
      // the table, so it never scrolls and the head never sticks. Nothing here
      // overflows sideways to begin with: the layout is fixed and the cells
      // that would elide instead. Handing the head back to whatever scrolls the
      // table is what keeps it in place.
      containerClassName="overflow-x-visible"
      className={cn("mx-2 my-2 w-[calc(100%-1rem)] table-fixed sm:mx-5 sm:w-[calc(100%-2.5rem)]", className)}
      {...props}
    />
  );
}

export function LeaderboardHeader({
  className,
  ...props
}: React.ComponentProps<typeof TableHeader>) {
  return (
    <TableHeader
      className={cn(
        "sticky top-2 backdrop-blur-[calc(var(--blur-xs)/2)] z-10 text-base [&_tr]:border-0 [&_th]:bg-sunken-opaque",
        className,
      )}
      {...props}
    />
  );
}

export const LeaderboardBody = TableBody;

export function LeaderboardRow({
  className,
  ...props
}: React.ComponentProps<typeof TableRow>) {
  return (
    <TableRow
      className={cn(
        "border-0 hover:bg-transparent",
        "[&>td]:transition-colors [&>td]:first:rounded-s-md [&>td]:last:rounded-e-md",
        // Below `md` the trailing wide-only columns are gone, so the cell
        // before them — the last one with only wide-only cells after it — is
        // the one that ends the row and has to round it off.
        "[&>:not([data-wide-only]):has(+[data-wide-only]):not(:has(~:not([data-wide-only])))]:rounded-e-md md:[&>:not([data-wide-only]):has(+[data-wide-only]):not(:has(~:not([data-wide-only])))]:rounded-e-none",
        "even:[&>td]:bg-muted hover:[&>td]:bg-accent",
        className,
      )}
      {...props}
    />
  );
}

export function LeaderboardHead({
  className,
  ...props
}: React.ComponentProps<typeof TableHead>) {
  return (
    <TableHead
      className={cn(
        "h-auto px-1 py-1 text-left font-bold text-foreground first:rounded-s-md last:rounded-e-md",
        className,
      )}
      {...props}
    />
  );
}

export function LeaderboardCell({
  className,
  ...props
}: React.ComponentProps<typeof TableCell>) {
  return <TableCell className={cn("px-1 py-1", className)} {...props} />;
}

/** Cell whose content is elided rather than pushing the table wider. */
export function NameCell({
  className,
  ...props
}: React.ComponentProps<typeof TableCell>) {
  return <LeaderboardCell className={cn("truncate", className)} {...props} />;
}

export function RankCell({
  className,
  children,
  ...props
}: React.ComponentProps<typeof TableCell>) {
  return (
    <LeaderboardCell className={cn("text-right", className)} {...props}>
      <code>{children}</code>
    </LeaderboardCell>
  );
}

export function TimeCell({
  className,
  children,
  ...props
}: React.ComponentProps<typeof TableCell>) {
  return (
    <LeaderboardCell
      className={cn("font-bold text-time italic", className)}
      {...props}
    >
      <code>{children}</code>
    </LeaderboardCell>
  );
}

/**
 * Widths of the columns whose content has a fixed size: a `Time` takes ~85px
 * in the monospace face, a date about as much, plus the sort button in its
 * head. Fixed rather than a share of the table, which shrinks below that on a
 * narrow one and spills them over each other — and no `max(%, rem)` either:
 * a table column treats a width mixing in a percentage as `auto`, and an auto
 * column is left with nothing once the percentages add up to the full width.
 * The name columns take no width and split whatever is left between them.
 */
export const TIME_COLUMN = "w-28 xl:w-36";
export const DATE_COLUMN = "w-28 xl:w-36";
/**
 * The head's "#" and its sort button (~41px), plus padding, which also fits a
 * rank of four digits. Any wider and the right-aligned rank drifts away from
 * the row's start.
 */
export const RANK_COLUMN = "w-14";

/** Secondary column, dropped on the narrow layout. */
export function WideOnlyCell({
  className,
  ...props
}: React.ComponentProps<typeof TableCell>) {
  return (
    <LeaderboardCell
      data-wide-only
      className={cn("hidden md:table-cell", className)}
      {...props}
    />
  );
}

export function WideOnlyHead({
  className,
  ...props
}: React.ComponentProps<typeof TableHead>) {
  return (
    <LeaderboardHead
      data-wide-only
      className={cn("hidden md:table-cell", className)}
      {...props}
    />
  );
}
