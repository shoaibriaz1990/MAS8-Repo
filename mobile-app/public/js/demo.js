// Offline demo client with sample data. Same interface as MaximoClient,
// so the whole app can be tried without a Maximo server.

const d = (days) => new Date(Date.now() + days * 864e5).toISOString();

const DATA = {
  sr: [
    { ticketid: '1201', description: 'Air conditioning not cooling in Building A, 2nd floor', status: 'NEW', reportedpriority: 2, assetnum: 'HVAC-1001', location: 'BLDG-A-2F', siteid: 'BEDFORD', reportdate: d(-1), reportedby: 'MSMITH', affectedperson: 'MSMITH' },
    { ticketid: '1200', description: 'Water leak near loading dock door 3', status: 'QUEUED', reportedpriority: 1, location: 'DOCK-03', siteid: 'NASHUA', reportdate: d(-2), reportedby: 'JJONES' },
    { ticketid: '1198', description: 'Conveyor belt making grinding noise', status: 'INPROG', reportedpriority: 2, assetnum: 'CONV-2040', location: 'PLANT-L1', siteid: 'BEDFORD', reportdate: d(-4), reportedby: 'WILSON' },
    { ticketid: '1195', description: 'Lights flickering in main office', status: 'RESOLVED', reportedpriority: 3, location: 'BLDG-A-1F', siteid: 'BEDFORD', reportdate: d(-9), reportedby: 'MSMITH' },
    { ticketid: '1190', description: 'Replace badge reader at gate 2', status: 'CLOSED', reportedpriority: 3, location: 'GATE-02', siteid: 'BEDFORD', reportdate: d(-20), reportedby: 'SECURITY' },
  ],
  wo: [
    { wonum: '5012', description: 'Inspect and recharge AHU-1 refrigerant', status: 'INPRG', worktype: 'CM', wopriority: 1, assetnum: 'HVAC-1001', location: 'BLDG-A-2F', siteid: 'BEDFORD', lead: 'RAMIREZ', reportdate: d(-1), schedstart: d(0), targcompdate: d(1) },
    { wonum: '5011', description: 'Quarterly PM - Main air compressor', status: 'APPR', worktype: 'PM', wopriority: 2, assetnum: 'COMP-3001', location: 'PLANT-UT', siteid: 'BEDFORD', lead: 'CHEN', reportdate: d(-3), schedstart: d(2), targcompdate: d(3) },
    { wonum: '5010', description: 'Replace conveyor drive bearing', status: 'WMATL', worktype: 'CM', wopriority: 2, assetnum: 'CONV-2040', location: 'PLANT-L1', siteid: 'BEDFORD', lead: 'WILSON', reportdate: d(-4), schedstart: d(1), targcompdate: d(4) },
    { wonum: '5009', description: 'Fix roof drain at dock area', status: 'WAPPR', worktype: 'EM', wopriority: 1, location: 'DOCK-03', siteid: 'NASHUA', reportdate: d(-2), targcompdate: d(2) },
    { wonum: '5005', description: 'Annual fire pump flow test', status: 'COMP', worktype: 'PM', wopriority: 1, assetnum: 'FP-0100', location: 'PLANT-UT', siteid: 'BEDFORD', lead: 'CHEN', reportdate: d(-14), schedstart: d(-10), targcompdate: d(-9) },
    { wonum: '5001', description: 'Lubricate packaging line gearbox', status: 'CLOSE', worktype: 'PM', wopriority: 3, assetnum: 'PKG-4410', location: 'PLANT-L2', siteid: 'BEDFORD', reportdate: d(-30), targcompdate: d(-28) },
  ],
  asset: [
    { assetnum: 'HVAC-1001', description: 'Air handling unit AHU-1', status: 'OPERATING', location: 'BLDG-A-2F', siteid: 'BEDFORD', assettype: 'HVAC', serialnum: 'AH-77821', manufacturer: 'CARRIER', priority: 1, installdate: d(-1600) },
    { assetnum: 'COMP-3001', description: 'Main air compressor 75 kW', status: 'OPERATING', location: 'PLANT-UT', siteid: 'BEDFORD', assettype: 'COMPRESSOR', serialnum: 'AC-1182', manufacturer: 'ATLAS', priority: 1, installdate: d(-2400) },
    { assetnum: 'CONV-2040', description: 'Assembly line conveyor #1', status: 'BROKEN', location: 'PLANT-L1', siteid: 'BEDFORD', assettype: 'CONVEYOR', serialnum: 'CV-2040', manufacturer: 'DORNER', priority: 2, installdate: d(-1900) },
    { assetnum: 'FP-0100', description: 'Fire pump - diesel driven', status: 'OPERATING', location: 'PLANT-UT', siteid: 'BEDFORD', assettype: 'PUMP', serialnum: 'FP-90031', manufacturer: 'PEERLESS', priority: 1, installdate: d(-3500) },
    { assetnum: 'PKG-4410', description: 'Packaging line gearbox', status: 'NOT READY', location: 'PLANT-L2', siteid: 'BEDFORD', assettype: 'GEARBOX', serialnum: 'GB-4410', manufacturer: 'SEW', priority: 3, installdate: d(-800) },
  ],
  location: [
    { location: 'BLDG-A-1F', description: 'Building A - 1st floor offices', status: 'OPERATING', type: 'OPERATING', siteid: 'BEDFORD' },
    { location: 'BLDG-A-2F', description: 'Building A - 2nd floor offices', status: 'OPERATING', type: 'OPERATING', siteid: 'BEDFORD' },
    { location: 'PLANT-L1', description: 'Production line 1', status: 'OPERATING', type: 'OPERATING', siteid: 'BEDFORD' },
    { location: 'PLANT-L2', description: 'Production line 2', status: 'NOT READY', type: 'OPERATING', siteid: 'BEDFORD' },
    { location: 'PLANT-UT', description: 'Plant utilities room', status: 'OPERATING', type: 'OPERATING', siteid: 'BEDFORD' },
    { location: 'DOCK-03', description: 'Loading dock door 3', status: 'OPERATING', type: 'OPERATING', siteid: 'NASHUA' },
  ],
  pr: [
    { prnum: '2104', description: 'Conveyor drive bearings (x4)', status: 'WAPPR', requestedby: 'WILSON', vendor: 'SKF', totalcost: 1280.5, currencycode: 'USD', siteid: 'BEDFORD', issuedate: d(-2), requireddate: d(5) },
    { prnum: '2103', description: 'R-410A refrigerant cylinders', status: 'APPR', requestedby: 'RAMIREZ', vendor: 'GRAINGER', totalcost: 640, currencycode: 'USD', siteid: 'BEDFORD', issuedate: d(-3), requireddate: d(1) },
    { prnum: '2099', description: 'Safety gloves and goggles', status: 'CLOSE', requestedby: 'CHEN', vendor: 'GRAINGER', totalcost: 312.75, currencycode: 'USD', siteid: 'BEDFORD', issuedate: d(-15), requireddate: d(-8) },
  ],
  po: [
    { ponum: '3307', description: 'Conveyor spare parts', status: 'WAPPR', vendor: 'SKF', purchaseagent: 'BUYER1', totalcost: 1280.5, currencycode: 'USD', siteid: 'BEDFORD', orderdate: d(-1), requireddate: d(5) },
    { ponum: '3306', description: 'HVAC refrigerant and filters', status: 'APPR', vendor: 'GRAINGER', purchaseagent: 'BUYER1', totalcost: 940, currencycode: 'USD', siteid: 'BEDFORD', orderdate: d(-3), requireddate: d(1) },
    { ponum: '3301', description: 'Annual fire pump service contract', status: 'INPRG', vendor: 'FIRESAFE', purchaseagent: 'BUYER2', totalcost: 5200, currencycode: 'USD', siteid: 'NASHUA', orderdate: d(-40), requireddate: d(-30) },
    { ponum: '3290', description: 'Office lighting retrofit', status: 'CLOSE', vendor: 'ACME ELEC', purchaseagent: 'BUYER2', totalcost: 12890, currencycode: 'USD', siteid: 'BEDFORD', orderdate: d(-90), requireddate: d(-60) },
  ],
};

const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));

export class DemoClient {
  constructor() {
    this.demo = true;
    this.baseUrl = 'Demo data';
    this.data = structuredClone(DATA);
    for (const [k, rows] of Object.entries(this.data)) {
      rows.forEach((r) => { r.href = `demo:${k}:${r[Object.keys(r)[0]]}`; });
    }
  }

  async login() {
    await wait(400);
    this.user = { personid: 'DEMO', displayname: 'Demo Technician', defsite: 'BEDFORD' };
    await this.loadSites();
    return this.user;
  }

  async loadSites() {
    this.sites = [
      { siteid: 'BEDFORD', description: 'Bedford manufacturing plant', orgid: 'EAGLENA' },
      { siteid: 'NASHUA', description: 'Nashua distribution center', orgid: 'EAGLENA' },
    ];
    this.site = this.user.defsite;
    return this.sites;
  }

  async list(mod, { search, status, countOnly } = {}) {
    await wait();
    const s = (search || '').toLowerCase();
    const items = this.data[mod.key].filter((r) =>
      (!status || r.status === status)
      && (!this.site || r.siteid === this.site)
      && (!s || Object.values(r).some((v) => String(v).toLowerCase().includes(s))));
    return { items: countOnly ? [] : items.map((r) => ({ ...r })), total: items.length, hasMore: false };
  }

  async count(mod, status) {
    return (await this.list(mod, { status, countOnly: true })).total;
  }

  async get(mod, record) {
    await wait();
    return { ...this.data[mod.key].find((r) => r.href === record.href) };
  }

  async create(mod, data) {
    await wait(500);
    const rows = this.data[mod.key];
    const next = String(Math.max(...rows.map((r) => Number(r[mod.id]) || 0)) + 1);
    const row = { [mod.id]: next, status: 'NEW', reportdate: new Date().toISOString(), reportedby: 'DEMO', ...data };
    row.href = `demo:${mod.key}:${next}`;
    rows.unshift(row);
    return { ...row };
  }

  async changeStatus(mod, record, status) {
    await wait(400);
    this.data[mod.key].find((r) => r.href === record.href).status = status;
  }
}
