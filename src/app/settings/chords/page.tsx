import type { Metadata } from "next";
import { redirect } from "next/navigation";
import ChordProEditor from "@/components/chordpro/ChordProEditor";
import ChordProList from "@/components/chordpro/ChordProList";
import { getMessages } from "@/i18n/server";
import { safeReturnPath } from "@/lib/returnPath";
import { getCurrentUser } from "@/lib/server/auth";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).header.pageTitles.chordSheets };
}

const id = (value: string | string[] | undefined): number | null =>
  typeof value === "string" && /^\d{1,15}$/.test(value) && Number(value) > 0 ? Number(value) : null;

/** The list of chord sheets, or the editor for `?song=&arrangement=&name=` (`from`: where "Back" leads). */
export default async function ChordSheetsPage({ searchParams }: PageProps<"/settings/chords">) {
  if ((await getCurrentUser())?.hub) redirect("/settings"); // not in the offline hub
  const query = await searchParams;
  const songId = id(query.song);
  const arrangementId = id(query.arrangement);
  const name = typeof query.name === "string" ? query.name : "";
  if (!songId || !arrangementId || !name) return <ChordProList />;
  const backHref = typeof query.from === "string" ? safeReturnPath(query.from) : "/settings/chords";
  return (
    <ChordProEditor key={`${arrangementId}:${name}`} songId={songId} arrangementId={arrangementId} name={name} backHref={backHref} />
  );
}
