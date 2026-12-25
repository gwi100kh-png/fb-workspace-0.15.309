/**
 * Choose setup participants exclusively from the profiles visible under the
 * main account-list filters. The optional picker query narrows that set.
 * "avt" is matched case-insensitively anywhere in the profile name.
 * @template {{ id: string, name: string }} T
 * @param {T[]} visibleProfiles
 * @param {'primary'|'secondary'} kind
 * @param {string} [search]
 * @returns {string[]}
 */
export function getSetupVisibleIds(visibleProfiles, kind, search = '') {
 const query = search.trim().toLocaleLowerCase();
 return visibleProfiles
  .filter(profile => (!query || profile.name.toLocaleLowerCase().includes(query)) &&
   (kind === 'secondary' ? /avt/i.test(profile.name) : !/avt/i.test(profile.name)))
  .map(profile => profile.id);
}
