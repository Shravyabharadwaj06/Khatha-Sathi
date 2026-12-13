// Translate browser storage failures into plain, actionable UI copy keys.

export function storageErrorKey(error) {
  const name = String(error?.name || '').toLowerCase();
  const message = String(error?.message || '').toLowerCase();
  const code = Number(error?.code || 0);
  if (
    name.includes('quota') || name.includes('ns_error_dom_quota') ||
    message.includes('quota') || message.includes('storage full') ||
    code === 22 || code === 1014
  ) return 'storage.full';
  if (
    name === 'securityerror' || name === 'invalidstateerror' || name === 'unknownerror' ||
    message.includes('no_idb') || message.includes('idb_open') ||
    message.includes('private') || message.includes('security')
  ) return 'storage.private';
  return 'storage.saveFailed';
}
