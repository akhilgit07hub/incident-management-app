const express = require('express')
const bodyParser = require('body-parser')

function createMockODataServer(port = 4004) {
  const app = express()
  app.use(bodyParser.json())

  let incidents = []
  let nextId = 1

  app.get('/odata/v4/processor/Incidents', (req, res) => {
    res.json({ value: incidents })
  })

  app.get('/odata/v4/processor/Customers', (req, res) => {
    res.json({ value: [] })
  })

  app.get('/odata/v4/processor/$metadata', (req, res) => {
    res.type('application/xml').send('<edmx:Edmx Version="4.0"></edmx:Edmx>')
  })

  app.post('/odata/v4/processor/Incidents', (req, res) => {
    const id = nextId++
    const entity = Object.assign({ ID: id }, req.body)
    incidents.push(entity)
    res.status(201).json(entity)
  })

  app.post(/draftActivate|draftEdit/, (req, res) => {
    res.status(200).json({})
  })

  app.patch('/odata/v4/processor/Incidents', (req, res) => {
    res.status(204).end()
  })

  // Support instance PATCH/DELETE and GET by matching path patterns
  app.patch(/Incidents\(ID=.*\)/, (req, res) => {
    res.status(204).end()
  })

  app.delete(/Incidents\(ID=.*\)/, (req, res) => {
    res.status(204).end()
  })

  app.get(/Incidents\(ID=.*\)/, (req, res) => {
    const decoded = decodeURIComponent(req.originalUrl || req.url || req.path)
    const match = decoded.match(/ID=(\d+)/)
    if (!match) return res.status(404).end()
    const id = Number(match[1])
    const entity = incidents.find(e => Number(e.ID) === id)
    if (!entity) return res.status(404).end()
    res.json(entity)
  })

  const server = app.listen(port)
  // Allow process to exit if only the mock server remains
  if (server.unref) server.unref()
  process.once('exit', () => server.close())
  process.once('SIGINT', () => server.close())
  return { app, server, port }
}

module.exports = { createMockODataServer }
