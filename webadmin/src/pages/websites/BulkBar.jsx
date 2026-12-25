import { useState } from 'react'
import { Square, Trash2 } from 'lucide-react'
import BulkBar from '../../components/BulkBar'
import usePermission from '../../hooks/usePermission'
import * as api from '../../api/websites'

const hasFiles = (s) => s.type !== 'proxy' && !!s.root_dir

export default function WebsiteBulkBar(props) {
  const { canEdit, canDelete } = usePermission()
  const [deleteFiles, setDeleteFiles] = useState(false)
  const actions = [
    {
      key: 'stop', label: 'Stop', icon: Square, show: canEdit('websites'), doing: 'Stopping', done: 'stopped',
      only: (s) => s.status === 'running', emptyHint: 'The selected websites are already stopped',
      message: 'These websites go offline until you start them again.',
      run: (s) => api.stopWebsite(s.uuid),
    },
    {
      key: 'delete', label: 'Delete', icon: Trash2, danger: true, show: canDelete('websites'), doing: 'Deleting', done: 'deleted',
      message: 'The nginx configs are removed and these websites stop serving.',
      onOpen: () => setDeleteFiles(false),
      detail: (s) => deleteFiles && hasFiles(s) && <span className="block pl-3 leading-5 text-danger">{s.root_dir}</span>,
      extra: (sites, busy) => {
        const n = sites.filter(hasFiles).length
        return n > 0 && (
          <label className="flex items-center gap-2"><input type="checkbox" checked={deleteFiles} disabled={busy} onChange={(e) => setDeleteFiles(e.target.checked)} /> Also delete the site files ({n})</label>
        )
      },
      run: (s) => api.deleteWebsite(s.uuid, deleteFiles && hasFiles(s)),
    },
  ]
  return <BulkBar noun="website" idOf={(s) => s.uuid} labelOf={(s) => s.domain} group={{ kind: 'website', refOf: (s) => s.uuid }} actions={actions} {...props} />
}
