import { createHandleWorkerRequest, type WorkerEnv } from './handler.ts'

const handleWorkerRequest = createHandleWorkerRequest()

export default {
  fetch: (request: Request, env: WorkerEnv) => handleWorkerRequest(request, env),
}
