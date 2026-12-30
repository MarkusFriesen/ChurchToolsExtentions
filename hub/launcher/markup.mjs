/** A text as it can stand in HTML and XML, also in an attribute. @param {string} text */
export const escapeMarkup = (text) => text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
