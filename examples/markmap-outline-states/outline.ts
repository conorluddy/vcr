// The outline in six states, and a line parser that knows nothing about markmap.

/** A line of Markdown and the first state that has it. */
const LINES: [from: number, line: string][] = [
  [0, "# Product launch"],
  [0, "## Research"],
  [0, "- Customer interviews"],
  [1, "- Survey"],
  [1, "  - Existing users"],
  [1, "  - People who left"],
  [0, "## Design"],
  [0, "- Wireframes"],
  [3, "- Review"],
  [2, "## Build"],
  [2, "### Backend"],
  [2, "1. Accounts"],
  [2, "2. Payments and refunds"],
  [4, "### Frontend"],
  [4, "- Checkout"],
  [4, "  - Address form"],
  [4, "    - Postcode lookup"],
  [5, "## Release"],
  [5, "- Review"],
  [5, "- Announcement"],
];
export const STATES = 6;
export const outline = (state: number) => LINES.filter(([from]) => from <= state).map(([, line]) => line).join("\n") + "\n";

/** Every heading and list item as "ancestor > … > label", in document order. Indent is two spaces a level. */
export function parseOutline(markdown: string): string[] {
  const headings: string[] = [];
  let items: string[] = [];
  const paths: string[] = [];
  for (const line of markdown.split("\n")) {
    const heading = /^(#+) (.+)$/.exec(line);
    const item = /^( *)(?:-|\d+\.) +(.+)$/.exec(line);
    if (heading) {
      headings.length = heading[1]!.length - 1;
      headings.push(heading[2]!);
      items = [];
      paths.push(headings.join(" > "));
    } else if (item) {
      items.length = item[1]!.length / 2;
      items.push(item[2]!);
      paths.push([...headings, ...items].join(" > "));
    }
  }
  return paths;
}
