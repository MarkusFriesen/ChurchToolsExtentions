/** md: info | dates | actions in one line; xs: name with the actions, dates below at full width. */
export const ROW_LAYOUT = {
  display: "grid",
  gridTemplateColumns: { xs: "minmax(0,1fr) auto", md: "minmax(0,1fr) minmax(0,260px) 190px" },
  gridTemplateAreas: { xs: '"info actions" "dates dates"', md: '"info dates actions"' },
  alignItems: "center",
  columnGap: 2,
  rowGap: 0.25,
} as const;
