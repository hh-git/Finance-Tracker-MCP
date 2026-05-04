#!/usr/bin/env node
const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const { z } = require('zod');
const { createFinanceDb } = require('../core/database');
const { createServices } = require('../core/services');
const { createMcpTools, textResult } = require('./tools');

function jsonSchemaToZodShape(schema) {
  const shape = {};
  for (const [key, prop] of Object.entries(schema.properties || {})) {
    let zt;
    const type = Array.isArray(prop.type) ? prop.type[0] : prop.type;
    if (prop.enum) zt = z.enum(prop.enum);
    else if (type === 'number') zt = z.number();
    else if (type === 'integer') zt = z.union([z.number().int(), z.string()]);
    else if (type === 'array') zt = z.array(z.any());
    else zt = z.any();
    if (!(schema.required || []).includes(key)) zt = zt.optional();
    shape[key] = zt;
  }
  return shape;
}

async function main() {
  const db = createFinanceDb();
  const services = createServices(db);
  const server = new McpServer({ name: 'finance-tracker', version: require('../../package.json').version || '1.0.0' });
  for (const t of createMcpTools(services)) {
    server.registerTool(t.name, { description: t.description, inputSchema: jsonSchemaToZodShape(t.inputSchema) }, async (args) => {
      try { return textResult(await t.handler(args || {})); }
      catch (error) { return { isError: true, content: [{ type: 'text', text: error.message }] }; }
    });
  }
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

if (require.main === module) {
  main().catch(err => { console.error(err); process.exit(1); });
}

module.exports = { main, jsonSchemaToZodShape };
