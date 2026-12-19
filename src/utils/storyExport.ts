import type { Evidence, Insight, Story } from '../types';
import { formatDate } from './dates';

export type ExportFormat = 'txt' | 'md';

/** Only looks inside shareable insights, so a private quote can never be returned. */
export function chapterQuote(insightId: string, shareable: Insight[]): Evidence | null {
  return shareable.find((insight) => insight.id === insightId)?.evidence[0] ?? null;
}

export function exportStory(story: Story, shareable: Insight[], format: ExportFormat): string {
  const prefix = (mark: string, text: string) => (text && format === 'md' ? `${mark} ${text}` : text);
  const chapters = story.chapters.flatMap((chapter) => {
    const evidence = chapterQuote(chapter.insightId, shareable);
    const quote = evidence
      ? `“${evidence.quote.replace(/\s*\n\s*/g, ' ')}” (${formatDate(evidence.date)})`
      : '';
    return [prefix('##', chapter.heading), chapter.body, prefix('>', quote)];
  });
  const parts = [prefix('#', story.title), story.opening, ...chapters, story.closing];
  return `${parts.filter((part) => part.trim()).join('\n\n')}\n`;
}

export function downloadText(content: string, fileName: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
