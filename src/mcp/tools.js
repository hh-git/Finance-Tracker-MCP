function textResult(value) {
  return { content: [{ type: 'text', text: JSON.stringify(value, null, 2) }] };
}

const schemas = {
  empty: { type: 'object', properties: {}, additionalProperties: false },
  id: { type: 'object', properties: { id: { type: ['integer','string'] } }, required: ['id'] }
};

function tool(name, description, inputSchema, handler) { return { name, description, inputSchema, handler }; }

function createMcpTools(services) {
  return [
    tool('list_platforms','List asset platforms with capital/profit summary.', schemas.empty, () => services.platforms.list()),
    tool('get_platform','Get one platform by id.', schemas.id, a => services.platforms.get(a.id)),
    tool('create_platform','Create an asset platform.', {type:'object',properties:{name:{type:'string'},currency:{type:'string',enum:['CNY','HKD','USD']},initial_capital:{type:'number'}},required:['name','currency']}, a => services.platforms.create(a)),
    tool('update_platform','Update a platform.', {type:'object',properties:{id:{type:['integer','string']},name:{type:'string'},currency:{type:'string',enum:['CNY','HKD','USD']},initial_capital:{type:'number'}},required:['id']}, a => services.platforms.update(a.id,a)),
    tool('delete_platform','Delete a platform and cascaded records.', schemas.id, a => services.platforms.delete(a.id)),

    tool('list_transactions','List trading records with pagination.', {type:'object',properties:{platform_id:{type:['integer','string']},page:{type:'integer'},limit:{type:'integer'}}}, a => services.transactions.list(a)),
    tool('get_transaction','Get one trading record.', schemas.id, a => services.transactions.get(a.id)),
    tool('create_transaction','Create a trading record.', {type:'object',properties:{platform_id:{type:['integer','string']},asset_name:{type:'string'},asset_code:{type:'string'},type:{type:'string',enum:['合约','现货','事件']},direction:{type:'string',enum:['开多','开空']},leverage:{type:'string'},quantity:{type:'string'},open_price:{type:'string'},close_price:{type:'string'},investment:{type:'string'},open_time:{type:'string'},close_time:{type:'string'},total_profit:{type:'string'},total_fee:{type:'string'},reason:{type:'string'}},required:['platform_id','asset_name','asset_code','type','direction','open_time']}, a => services.transactions.create(a)),
    tool('update_transaction','Update a trading record.', {type:'object',properties:{id:{type:['integer','string']}},required:['id'],additionalProperties:true}, a => services.transactions.update(a.id,a)),
    tool('delete_transaction','Delete a trading record.', schemas.id, a => services.transactions.delete(a.id)),
    tool('batch_delete_transactions','Delete multiple trading records.', {type:'object',properties:{ids:{type:'array',items:{type:['integer','string']}}},required:['ids']}, a => services.transactions.batchDelete(a.ids)),
    tool('get_transaction_stats','Get aggregate trading statistics.', {type:'object',properties:{platform_id:{type:['integer','string']}}}, a => services.transactions.stats(a)),
    tool('list_asset_codes','List traded asset symbols.', {type:'object',properties:{platform_id:{type:['integer','string']}}}, a => services.transactions.assetCodes(a)),
    tool('get_asset_stats','Get statistics for one asset code.', {type:'object',properties:{asset_code:{type:'string'},platform_id:{type:['integer','string']}},required:['asset_code']}, a => services.transactions.assetStats(a.asset_code,a)),

    tool('list_fund_records','List deposit/withdrawal fund records.', {type:'object',properties:{platform_id:{type:['integer','string']},page:{type:'integer'},limit:{type:'integer'}}}, a => services.fundRecords.list(a)),
    tool('create_fund_record','Create a deposit or withdrawal fund record.', {type:'object',properties:{platform_id:{type:['integer','string']},type:{type:'string',enum:['存入','取出']},amount:{type:['number','string']},record_time:{type:'string'},note:{type:'string'}},required:['platform_id','type','amount','record_time']}, a => services.fundRecords.create(a)),
    tool('update_fund_record','Update a fund record.', {type:'object',properties:{id:{type:['integer','string']}},required:['id'],additionalProperties:true}, a => services.fundRecords.update(a.id,a)),
    tool('delete_fund_record','Delete a fund record.', schemas.id, a => services.fundRecords.delete(a.id)),
    tool('get_fund_summary','Get fund-flow summary by platform.', schemas.empty, () => services.fundRecords.summaryByPlatform()),
    tool('get_platform_fund_status','Get current fund status for a platform.', {type:'object',properties:{platform_id:{type:['integer','string']}},required:['platform_id']}, a => services.fundRecords.platformStatus(a.platform_id)),

    tool('get_overview','Get portfolio overview in a display currency.', {type:'object',properties:{currency:{type:'string',enum:['CNY','HKD','USD']}}}, a => services.overview.get(a)),
    tool('get_distribution','Get platform capital distribution.', {type:'object',properties:{currency:{type:'string',enum:['CNY','HKD','USD']}}}, a => services.overview.distribution(a)),
    tool('get_trend','Get monthly realized-profit trend.', {type:'object',properties:{currency:{type:'string',enum:['CNY','HKD','USD']},months:{type:'integer'}}}, a => services.overview.trend(a)),

    tool('list_exchange_rates','List exchange rates.', schemas.empty, () => services.exchangeRates.list()),
    tool('set_exchange_rate','Set exchange rate.', {type:'object',properties:{from:{type:'string'},to:{type:'string'},rate:{type:'number'}},required:['from','to','rate']}, a => services.exchangeRates.set(a.from,a.to,a.rate)),

    tool('export_data','Export all portfolio data.', schemas.empty, () => services.settings.exportAll()),
    tool('import_data','Import portfolio data.', {type:'object',additionalProperties:true}, a => services.settings.importAll(a)),
    tool('get_database_status','Get SQLite database status.', schemas.empty, () => services.settings.databaseStatus()),
    tool('optimize_database','Run ANALYZE and VACUUM.', schemas.empty, () => services.settings.optimizeDatabase())
  ];
}

module.exports = { createMcpTools, textResult };
