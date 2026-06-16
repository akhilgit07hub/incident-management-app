const axios = require('axios')
const path = require('path')
const { createMockODataServer } = require(path.join(process.cwd(),'test-helpers','mock-server'))

let serverStarted = false
let serverInfo

function ensureServer() {
  if (!serverStarted) {
    serverInfo = createMockODataServer(process.env.API_BUSINESS_PARTNER_PORT || 4004)
    serverStarted = true
  }
  return serverInfo
}

module.exports = function cdsTest(cwd, opts) {
  const port = process.env.API_BUSINESS_PARTNER_PORT || 4004
  ensureServer()
  const baseURL = process.env.CDS_TEST_BASE_URL || process.env.API_BUSINESS_PARTNER_URL || `http://localhost:${port}`
  const client = axios.create({ baseURL, validateStatus: () => true })

  const GET = (path) => client.get(path)
  const POST = (path, data) => client.post(path, data)
  const PATCH = (path, data) => client.patch(path, data)
  const DELETE = (path) => client.delete(path)

  return { GET, POST, PATCH, DELETE, axios: client }
}
