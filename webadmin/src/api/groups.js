import client from './client'

export const getGroups = () => client.get('/groups').then((r) => r.data)
export const createGroup = (d) => client.post('/groups', d).then((r) => r.data)
export const updateGroup = (uuid, d) => client.put(`/groups/${uuid}`, d).then((r) => r.data)
export const deleteGroup = (uuid) => client.delete(`/groups/${uuid}`).then((r) => r.data)
// group: group uuid, or '' to take the item out of its group
export const assignGroup = (kind, ref, group) => client.put('/groups/assign', { kind, ref, group }).then((r) => r.data)
