// Goes up each time the API accepts a change to a category or speaker. While the mock still answers the other admin
// screens, it re-reads the live categories and speakers when this changes (see syncLiveLibrary in the admin mock),
// so a speaker added on the API can be chosen for a sermon straight away.
let version = 0;

export const libraryVersion = () => version;

export function bumpLibraryVersion() {
  version += 1;
}
