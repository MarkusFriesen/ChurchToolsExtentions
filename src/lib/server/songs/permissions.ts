/** What a user may do with the songs of a category. */
export interface SongPermissions {
  /** Category ids the user may view (includes the editable ones). */
  view: number[];
  /** Category ids the user may edit. */
  edit: number[];
}

/** Files of unknown category (e.g. uploaded into the store) are visible to everybody with song access. */
export const canViewCategory = (p: SongPermissions, categoryId: number | null | undefined): boolean =>
  categoryId == null || p.view.includes(categoryId);

export const canEditCategory = (p: SongPermissions, categoryId: number | null | undefined): boolean =>
  categoryId != null && p.edit.includes(categoryId);

/** Uploading into the store needs the edit right for at least one song category. */
export const canUploadToStore = (p: SongPermissions): boolean => p.edit.length > 0;
