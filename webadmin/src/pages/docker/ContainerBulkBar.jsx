import { RotateCw, Square, Trash2 } from 'lucide-react'
import BulkBar from '../../components/BulkBar'
import usePermission from '../../hooks/usePermission'
import * as api from '../../api/docker'

const running = (c) => c.state === 'running'
const emptyHint = 'None of the selected containers is running'

export default function ContainerBulkBar(props) {
  const { canEdit, canDelete } = usePermission()
  const actions = [
    {
      key: 'restart', label: 'Restart', icon: RotateCw, show: canEdit('docker'), doing: 'Restarting', done: 'restarted', only: running, emptyHint,
      message: 'These containers restart one after another and are briefly unavailable.',
      run: (c) => api.containerAction(c.id, 'restart'),
    },
    {
      key: 'stop', label: 'Stop', icon: Square, show: canEdit('docker'), doing: 'Stopping', done: 'stopped', only: running, emptyHint,
      message: 'These containers stay down until you start them again.',
      run: (c) => api.containerAction(c.id, 'stop'),
    },
    {
      key: 'delete', label: 'Delete', icon: Trash2, danger: true, show: canDelete('docker'), doing: 'Deleting', done: 'deleted',
      message: 'The containers are force-removed, even while running. Data in anonymous volumes is lost.',
      run: (c) => api.removeContainer(c.id),
    },
  ]
  return <BulkBar noun="container" idOf={(c) => c.id} labelOf={(c) => c.name} group={{ kind: 'container', refOf: (c) => c.name }} actions={actions} {...props} />
}
