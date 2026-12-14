import type {
  Asset,
  AuditEvent,
  Column,
  Connection,
  GlossaryTerm,
  GoldenValue,
  MatchCandidate,
  Product,
  ScalarField,
  SourceRecord,
  SyncTarget,
} from '../domain/types';

/* ------------------------------------------------------------------ */
/* Columns                                                             */
/* ------------------------------------------------------------------ */

const tech = (name: string, type: string): Column => ({ name, type, technical: true });
const TECH_COLS: Column[] = [
  tech('_load_ts', 'TIMESTAMP'),
  tech('_batch_id', 'VARCHAR'),
  tech('_source_file', 'VARCHAR'),
  tech('_row_hash', 'VARCHAR'),
  tech('_ingested_by', 'VARCHAR'),
];

const M22_COLUMNS: Column[] = [
  { name: 'transaction_id', type: 'VARCHAR' },
  { name: 'loan_id', type: 'VARCHAR' },
  { name: 'customer_id', type: 'VARCHAR' },
  { name: 'principal_amt', type: 'NUMBER(18,2)' },
  { name: 'interest_amt', type: 'NUMBER(18,2)' },
  { name: 'fee_amt', type: 'NUMBER(18,2)' },
  { name: 'penalty_amt', type: 'NUMBER(18,2)' },
  { name: 'repayment_amt', type: 'NUMBER(18,2)' },
  { name: 'transaction_date', type: 'DATE' },
  { name: 'value_date', type: 'DATE' },
  { name: 'channel', type: 'VARCHAR' },
  { name: 'currency', type: 'CHAR(3)' },
  { name: 'office_id', type: 'VARCHAR' },
  { name: 'reversal_ind', type: 'BOOLEAN' },
  { name: 'transaction_type', type: 'VARCHAR' },
  ...TECH_COLS,
];

const cols = (...names: [string, string][]): Column[] => [...names.map(([name, type]) => ({ name, type })), ...TECH_COLS.slice(0, 2)];

/* ------------------------------------------------------------------ */
/* Assets (what the registration service has registered)               */
/* ------------------------------------------------------------------ */

export const SEED_ASSETS: Asset[] = [
  {
    id: 'M22_LOAN_TRANSACTION',
    name: 'M22_LOAN_TRANSACTION',
    path: 'snowflake:FINANCE.LOANS.M22_LOAN_TRANSACTION',
    source: 'SF',
    physicalType: 'table',
    columns: M22_COLUMNS,
    updatedAgo: '2 h ago',
    isNew: true,
    dq: { score: 98, rules: 6, openIssues: 0, lastRun: 'Today 02:30' },
    lineage: { upstream: ['core_banking.repayments (Kafka)'], downstream: ['Finance reconciliation dashboard', 'Risk delinquency model'] },
  },
  {
    id: 'LOAN_REPAYMENT_SCHEDULE',
    name: 'LOAN_REPAYMENT_SCHEDULE',
    path: 'snowflake:FINANCE.LOANS.REPAYMENT_SCHEDULE',
    source: 'SF',
    physicalType: 'view',
    columns: cols(['loan_id', 'VARCHAR'], ['instalment_no', 'NUMBER'], ['due_date', 'DATE'], ['principal_amt', 'NUMBER(18,2)'], ['interest_amt', 'NUMBER(18,2)']),
    updatedAgo: '2 h ago',
    isNew: true,
    dq: null,
    lineage: null,
  },
  {
    id: 'FX_RATES_DAILY',
    name: 'FX_RATES_DAILY',
    path: 'snowflake:REF.MARKET.FX_RATES_DAILY',
    source: 'SF',
    physicalType: 'table',
    columns: cols(['currency_pair', 'VARCHAR'], ['rate', 'NUMBER(18,8)'], ['rate_date', 'DATE']),
    updatedAgo: '5 h ago',
    isNew: true,
    governanceType: 'Reference Data',
    govTypeSource: { kind: 'person', by: 'Marcus Lee' },
  },
  {
    id: 'VENDOR_SPEND_DASH',
    name: 'VENDOR_SPEND_DASH',
    path: 'looker:Procurement / Vendor Spend',
    source: 'LK',
    physicalType: 'dashboard',
    columns: [],
    updatedAgo: '1 d ago',
    governanceType: 'Reporting Asset',
    govTypeSource: { kind: 'catalog', catalog: 'Looker' },
  },
  {
    id: 'collateral_valuations.parquet',
    name: 'collateral_valuations.parquet',
    path: 's3://proc-landing/collateral/',
    source: 'S3',
    physicalType: 'parquet',
    columns: cols(['loan_id', 'VARCHAR'], ['collateral_type', 'VARCHAR'], ['valuation_amt', 'DOUBLE'], ['valued_on', 'DATE']),
    updatedAgo: '3 h ago',
    isNew: true,
  },
  {
    id: 'LOAN_EVENTS',
    name: 'LOAN_EVENTS',
    path: 'databricks:finance.loans.loan_events',
    source: 'DB',
    physicalType: 'table',
    columns: cols(['event_id', 'STRING'], ['loan_id', 'STRING'], ['event_type', 'STRING'], ['event_ts', 'TIMESTAMP']),
    updatedAgo: '1 h ago',
    isNew: true,
  },
  {
    id: 'ORDERS_STREAM',
    name: 'ORDERS_STREAM',
    path: 'kafka:procurement.orders.v2',
    source: 'KF',
    physicalType: 'stream',
    columns: cols(['order_id', 'STRING'], ['supplier_id', 'STRING'], ['amount', 'DOUBLE']),
    updatedAgo: '25 min ago',
    isNew: true,
  },
  {
    id: 'STG_PAYMENTS',
    name: 'STG_PAYMENTS',
    path: 'snowflake:STAGING.PAYMENTS.STG_PAYMENTS',
    source: 'SF',
    physicalType: 'table',
    columns: cols(['payment_id', 'VARCHAR'], ['amount', 'NUMBER(18,2)']),
    updatedAgo: '20 min ago',
  },
  {
    id: 'RAW_LOANS_CSV',
    name: 'RAW_LOANS_CSV',
    path: 's3://fractal-raw/loans/2024/',
    source: 'S3',
    physicalType: 'csv',
    columns: cols(['loan_id', 'STRING'], ['outstanding_bal', 'DOUBLE']),
    updatedAgo: '12 h ago',
  },
  {
    id: 'EXT_CREDIT_BUREAU',
    name: 'EXT_CREDIT_BUREAU',
    path: 's3://external/bureau/daily/',
    source: 'S3',
    physicalType: 'parquet',
    columns: cols(['customer_id', 'STRING'], ['risk_score', 'INT']),
    updatedAgo: '1 d ago',
    governanceType: 'Reference Data',
    govTypeSource: { kind: 'catalog', catalog: 'Collibra' },
  },
  // ---- Data Products already in governance ----
  {
    id: 'CUSTOMER_360',
    name: 'CUSTOMER_360',
    path: 'snowflake:CURATED.CUSTOMER.C360',
    source: 'SF',
    physicalType: 'table',
    columns: cols(['customer_id', 'VARCHAR'], ['segment', 'VARCHAR'], ['office_id', 'VARCHAR']),
    updatedAgo: '1 d ago',
    governanceType: 'Data Product',
    govTypeSource: { kind: 'person', by: 'Sarah Chen' },
    dq: { score: 91, rules: 4, openIssues: 2, lastRun: 'Today 01:10' },
  },
  {
    id: 'PAYMENTS_FACT',
    name: 'PAYMENTS_FACT',
    path: 'snowflake:FACT.PAYMENTS.FCT_PAYMENTS',
    source: 'SF',
    physicalType: 'table',
    columns: cols(['payment_id', 'VARCHAR'], ['payment_method', 'VARCHAR'], ['transaction_type', 'VARCHAR'], ['amount', 'NUMBER(18,2)']),
    updatedAgo: '15 min ago',
    governanceType: 'Data Product',
    govTypeSource: { kind: 'person', by: 'Marcus Lee' },
    dq: null,
    lineage: { upstream: ['STG_PAYMENTS'], downstream: ['Spend analytics dashboard'] },
  },
  {
    id: 'SUPPLIER_MASTER',
    name: 'SUPPLIER_MASTER',
    path: 'snowflake:PROCUREMENT.MDM.SUPPLIER_MASTER',
    source: 'SF',
    physicalType: 'table',
    columns: cols(['supplier_id', 'VARCHAR'], ['legal_name', 'VARCHAR'], ['risk_tier', 'VARCHAR']),
    updatedAgo: '6 h ago',
    governanceType: 'Data Product',
    govTypeSource: { kind: 'person', by: 'Sarah Chen' },
  },
  {
    id: 'RISK_SCORECARD',
    name: 'RISK_SCORECARD',
    path: 'snowflake:RISK.MODELS.RISK_SCORECARD',
    source: 'SF',
    physicalType: 'table',
    columns: cols(['customer_id', 'VARCHAR'], ['risk_score', 'NUMBER']),
    updatedAgo: '2 d ago',
    governanceType: 'Data Product',
    govTypeSource: { kind: 'person', by: 'Priya Nair' },
  },
  {
    id: 'VENDOR_RISK',
    name: 'VENDOR_RISK',
    path: 'snowflake:RISK.VENDOR.VENDOR_RISK',
    source: 'SF',
    physicalType: 'table',
    columns: cols(['vendor_id', 'VARCHAR'], ['risk_score', 'NUMBER']),
    updatedAgo: '1 d ago',
    governanceType: 'Data Product',
    govTypeSource: { kind: 'person', by: 'Sarah Chen' },
  },
  {
    id: 'LEDGER_DP',
    name: 'LEDGER_DP',
    path: 'snowflake:FINANCE.GL.LEDGER',
    source: 'SF',
    physicalType: 'table',
    columns: cols(['account_id', 'VARCHAR'], ['outstanding_bal', 'NUMBER(18,2)'], ['posting_date', 'DATE']),
    updatedAgo: '4 h ago',
    governanceType: 'Data Product',
    govTypeSource: { kind: 'person', by: 'Elena Rossi' },
    dq: { score: 99, rules: 9, openIssues: 0, lastRun: 'Today 03:00' },
  },
  {
    id: 'CLAIMS_TRIAGE',
    name: 'CLAIMS_TRIAGE',
    path: 'kafka:claims.triage.events',
    source: 'KF',
    physicalType: 'stream',
    columns: cols(['claim_id', 'STRING'], ['customer_id', 'STRING'], ['priority', 'STRING']),
    updatedAgo: '3 h ago',
    governanceType: 'Data Product',
    govTypeSource: { kind: 'person', by: 'Sarah Chen' },
  },
  {
    id: 'KYC_VERIFIED',
    name: 'KYC_VERIFIED',
    path: 'snowflake:CUSTOMER.KYC.KYC_VERIFIED',
    source: 'SF',
    physicalType: 'table',
    columns: cols(['customer_id', 'VARCHAR'], ['verified_on', 'DATE'], ['office_id', 'VARCHAR']),
    updatedAgo: '2 d ago',
    governanceType: 'Data Product',
    govTypeSource: { kind: 'person', by: 'Sarah Chen' },
    dq: { score: 96, rules: 5, openIssues: 1, lastRun: 'Today 04:00' },
    lineage: { upstream: ['CUSTOMER_360'], downstream: ['Onboarding dashboard'] },
  },
  {
    id: 'INVOICE_FACT',
    name: 'INVOICE_FACT',
    path: 'databricks:finance.ap.invoice_fact',
    source: 'DB',
    physicalType: 'table',
    columns: cols(['invoice_id', 'STRING'], ['supplier_id', 'STRING'], ['payment_method', 'STRING'], ['amount', 'DECIMAL(18,2)']),
    updatedAgo: '1 d ago',
    governanceType: 'Data Product',
    govTypeSource: { kind: 'person', by: 'Marcus Lee' },
    dq: { score: 94, rules: 7, openIssues: 1, lastRun: 'Today 05:15' },
  },
  {
    id: 'SPEND_CUBE',
    name: 'SPEND_CUBE',
    path: 'bigquery:procurement.analytics.spend_cube',
    source: 'BQ',
    physicalType: 'table',
    columns: cols(['supplier_id', 'STRING'], ['category', 'STRING'], ['spend_amt', 'NUMERIC']),
    updatedAgo: '7 h ago',
    governanceType: 'Data Product',
    govTypeSource: { kind: 'person', by: 'Marcus Lee' },
  },
];

/* ------------------------------------------------------------------ */
/* What discovery found for not-yet-governed assets (used on Promote)  */
/* ------------------------------------------------------------------ */

export interface PromoteCandidates {
  sources: SourceRecord[];
  matches: MatchCandidate[];
  aiSuggestion?: Product['aiSuggestion'];
  /** Terms already linked to this asset in a source catalog. */
  catalogTerms?: string[];
}

export const PROMOTE_CANDIDATES: Record<string, PromoteCandidates> = {
  M22_LOAN_TRANSACTION: {
    sources: [
      {
        source: 'SF',
        anchor: true,
        ref: 'FINANCE.LOANS.M22_LOAN_TRANSACTION',
        values: { description: 'M22 loan txn load', classification: 'Internal', owner: 'svc_finance_admin', refreshFrequency: 'Daily' },
      },
      {
        source: 'UC',
        ref: 'finance.loans.m22_loan_txn',
        values: {
          businessName: 'Loan transactions (M22)',
          description: 'Repayment events from core banking, daily load.',
          domain: 'Finance',
          classification: 'Internal',
          owner: 'Arjun Patel',
          refreshFrequency: 'Daily',
        },
      },
      {
        source: 'COL',
        ref: 'Loan Repayment Transactions',
        values: {
          businessName: 'Loan Repayment Transactions',
          description: 'All loan repayment events incl. principal, interest, fees.',
          domain: 'Finance',
          classification: 'Confidential',
          owner: 'Finance Data Office',
          steward: 'Sarah Chen',
          refreshFrequency: 'Hourly',
        },
      },
      {
        source: 'PV',
        ref: 'LOAN_TXN_ARCHIVE',
        values: { description: 'Monthly snapshot of loan transactions.', refreshFrequency: 'Monthly' },
      },
    ],
    matches: [
      { source: 'UC', ref: 'finance.loans.m22_loan_txn', label: 'm22_loan_txn', evidence: 'Similar name · 18 of 20 columns match · same owner email', decision: 'suggested' },
      { source: 'COL', ref: 'Loan Repayment Transactions', label: '"Loan Repayment Transactions"', evidence: 'Linked to the Snowflake path · 20 of 20 columns match', decision: 'suggested' },
      { source: 'PV', ref: 'LOAN_TXN_ARCHIVE', label: 'LOAN_TXN_ARCHIVE', evidence: 'Similar name · 12 of 20 columns · refreshed monthly', decision: 'suggested' },
    ],
    aiSuggestion: {
      field: 'description',
      value:
        'Every loan repayment event from core banking, including principal, interest, fees and channel. Loaded daily and used by Finance and Risk for reconciliation.',
    },
    catalogTerms: ['repayment', 'customer'],
  },
};

/* ------------------------------------------------------------------ */
/* Products already in governance                                      */
/* ------------------------------------------------------------------ */

const DEFAULT_SYNC = (): SyncTarget[] => [
  { id: 'COL', status: 'not_requested' },
  { id: 'UC', status: 'not_requested' },
  { id: 'PV', status: 'unavailable' },
];

function base(assetId: string, promotedBy: string, anchorValues: SourceRecord['values'], extra: Partial<Product> = {}): Product {
  const asset = SEED_ASSETS.find((a) => a.id === assetId)!;
  return {
    assetId,
    promotedBy,
    matches: [],
    sources: [{ source: asset.source, anchor: true, ref: asset.path.split(':').slice(1).join(':'), values: anchorValues }],
    golden: {},
    dqRules: '',
    terms: [],
    columnMap: {},
    draft: { version: 1, state: 'draft' },
    approved: null,
    review: null,
    sync: DEFAULT_SYNC(),
    marketplace: { accessPolicy: null, publishedVersion: null },
    ...extra,
  };
}

const w = (value: string, by: string): GoldenValue => ({ value, origin: { kind: 'written', by } });

function snapshotOf(values: Record<ScalarField, string>, by: string) {
  const golden = {} as Record<ScalarField, GoldenValue>;
  (Object.keys(values) as ScalarField[]).forEach((k) => (golden[k] = w(values[k], by)));
  return golden;
}

const PAYMENTS_V2 = {
  businessName: 'Payments Fact',
  description: 'Settled card and ACH payments, one row per payment, used for daily cash reconciliation and spend analytics.',
  domain: 'Finance',
  classification: 'Internal',
  owner: 'Arjun Patel',
  steward: 'Marcus Lee',
  refreshFrequency: 'Daily',
};

const KYC_V1 = {
  businessName: 'KYC Verified Customers',
  description: 'Customers who passed Know Your Customer checks, with verification date and branch, used by onboarding and compliance reporting.',
  domain: 'Customer',
  classification: 'Confidential',
  owner: 'Arjun Patel',
  steward: 'Sarah Chen',
  refreshFrequency: 'Daily',
};

const INVOICE_V1 = {
  businessName: 'Invoice Fact',
  description: 'Every supplier invoice received by Accounts Payable, one row per invoice line, with amounts, payment method and due dates.',
  domain: 'Procurement',
  classification: 'Internal',
  owner: 'Marcus Lee',
  steward: 'Elena Rossi',
  refreshFrequency: 'Daily',
};

const SPEND_V1 = {
  businessName: 'Spend Cube',
  description: 'Procurement spend aggregated by supplier, category and month, used for category management and savings tracking.',
  domain: 'Procurement',
  classification: 'Internal',
  owner: 'Marcus Lee',
  steward: 'Sarah Chen',
  refreshFrequency: 'Weekly',
};

export const SEED_PRODUCTS: Record<string, Product> = {
  CUSTOMER_360: base(
    'CUSTOMER_360',
    'Sarah Chen',
    { businessName: 'Customer 360 View', description: 'Customer master view', domain: 'Customer', classification: 'Confidential', owner: 'Sarah Chen', steward: 'Sarah Chen', refreshFrequency: 'Daily' },
    {
      sources: [
        { source: 'SF', anchor: true, ref: 'CURATED.CUSTOMER.C360', values: { businessName: 'Customer 360 View', description: 'Customer master view', domain: 'Customer', classification: 'Confidential', owner: 'Sarah Chen', steward: 'Sarah Chen', refreshFrequency: 'Daily' } },
        { source: 'BQ', ref: 'analytics.customer_360', values: { description: 'Unified customer profile across products and channels, used for marketing and service analytics.', classification: 'Restricted', refreshFrequency: 'Daily' } },
      ],
      matches: [{ source: 'BQ', ref: 'analytics.customer_360', label: 'customer_360', evidence: 'Same name · 41 of 42 columns match', decision: 'confirmed' }],
      terms: ['customer'],
    },
  ),
  SUPPLIER_MASTER: base(
    'SUPPLIER_MASTER',
    'Sarah Chen',
    {},
    {
      sources: [
        { source: 'SF', anchor: true, ref: 'PROCUREMENT.MDM.SUPPLIER_MASTER', values: { businessName: 'Supplier Master', description: 'Golden list of approved suppliers with legal entity, tax ID, payment terms and risk tier, maintained by Procurement Ops.', domain: 'Procurement', classification: 'Internal', owner: 'Marcus Lee', steward: 'Sarah Chen', refreshFrequency: 'Daily' } },
        { source: 'S3', ref: 's3://proc-mdm/suppliers/', values: { classification: 'Confidential', refreshFrequency: 'Weekly' } },
      ],
      matches: [{ source: 'S3', ref: 's3://proc-mdm/suppliers/', label: 'suppliers/ export', evidence: 'Same key columns · daily file drop', decision: 'confirmed' }],
      terms: ['supplier'],
    },
  ),
  RISK_SCORECARD: base('RISK_SCORECARD', 'Priya Nair', { domain: 'Risk', steward: 'Priya Nair', refreshFrequency: 'Weekly' }),
  VENDOR_RISK: base(
    'VENDOR_RISK',
    'Sarah Chen',
    { businessName: 'Vendor Risk', description: 'Vendor risk scores.', domain: 'Risk', classification: 'Internal', owner: 'Arjun Patel', steward: 'Sarah Chen', refreshFrequency: 'Monthly' },
    {
      dqRules: 'Score between 0 and 100',
      terms: ['supplier'],
      draft: { version: 1, state: 'changes_requested' },
      review: {
        requestedBy: 'Sarah Chen',
        submittedAt: 'Dec 10',
        due: 'Dec 12',
        note: 'First certification for the vendor risk table.',
        comments: [{ id: 'c-vr-1', by: 'Arjun Patel', at: 'Dec 11', text: 'Description is too thin: say which vendors are covered and how the score is calculated. The DQ rule also needs business wording.' }],
      },
    },
  ),
  LEDGER_DP: base(
    'LEDGER_DP',
    'Elena Rossi',
    { businessName: 'General Ledger', description: 'Posted general ledger balances by account and day, the source of truth for Finance month-end close and reporting.', domain: 'Finance', classification: 'Confidential', owner: 'David Okafor', steward: 'Elena Rossi', refreshFrequency: 'Daily' },
    { dqRules: 'Every posting has a valid account ID and a posting date within an open period; debits equal credits per day.' },
  ),
  CLAIMS_TRIAGE: base(
    'CLAIMS_TRIAGE',
    'Sarah Chen',
    { businessName: 'Claims Triage Signals', description: 'Real-time stream of insurance claims with triage priority, used by the claims team to route urgent cases within minutes.', domain: 'Risk', classification: 'Confidential', owner: 'Arjun Patel', steward: 'Sarah Chen', refreshFrequency: 'Real-time' },
    {
      dqRules: 'Every claim event has a claim ID, a customer ID and one of the four agreed priority levels.',
      terms: ['customer'],
      draft: { version: 1, state: 'in_review' },
      review: { requestedBy: 'Sarah Chen', submittedAt: 'Dec 9', due: 'Dec 11', overdue: true, note: 'Ready for certification. Priority levels agreed with the claims team.', comments: [] },
    },
  ),
  PAYMENTS_FACT: base(
    'PAYMENTS_FACT',
    'Marcus Lee',
    PAYMENTS_V2,
    {
      golden: {
        description: w('Every settled payment across card, ACH, wire and internal transfer, one row per payment, used for cash reconciliation and spend analytics.', 'Marcus Lee'),
        refreshFrequency: w('Hourly', 'Marcus Lee'),
      },
      dqRules: 'Every payment has a payment ID, a positive amount and a settlement date; duplicates are rejected.',
      terms: ['transaction-type', 'payment-type'],
      draft: { version: 3, state: 'in_review' },
      approved: {
        version: 2,
        by: 'Arjun Patel',
        at: 'Nov 28',
        snapshot: { golden: snapshotOf(PAYMENTS_V2, 'Marcus Lee'), dqRules: 'Every payment has a payment ID, a positive amount and a settlement date; duplicates are rejected.', terms: ['transaction-type'] },
      },
      review: { requestedBy: 'Marcus Lee', submittedAt: 'Dec 13', due: 'Dec 15', dueSoon: true, note:'Now covers wire and internal transfers; refresh moved to hourly.', comments: [] },
      sync: [
        { id: 'COL', status: 'succeeded', written: 9, at: 'Nov 28' },
        { id: 'UC', status: 'failed', written: 0, at: 'Nov 28', errors: [{ field: 'All fields', message: 'Unity Catalog API returned 403: service principal lacks MODIFY on finance.payments' }] },
        { id: 'PV', status: 'unavailable' },
      ],
      marketplace: { accessPolicy: 'Finance · internal readers', publishedVersion: 2 },
    },
  ),
  KYC_VERIFIED: base('KYC_VERIFIED', 'Sarah Chen', KYC_V1, {
    dqRules: 'Every customer has exactly one verification record with a verification date not in the future.',
    terms: ['customer'],
    draft: null,
    approved: { version: 1, by: 'Arjun Patel', at: 'Nov 20', snapshot: { golden: snapshotOf(KYC_V1, 'Sarah Chen'), dqRules: 'Every customer has exactly one verification record with a verification date not in the future.', terms: ['customer'] } },
    sync: [
      { id: 'COL', status: 'succeeded', written: 9, at: 'Nov 20' },
      { id: 'UC', status: 'succeeded', written: 9, at: 'Nov 20' },
      { id: 'PV', status: 'unavailable' },
    ],
    marketplace: { accessPolicy: 'Customer · internal readers', publishedVersion: 1 },
  }),
  INVOICE_FACT: base('INVOICE_FACT', 'Marcus Lee', INVOICE_V1, {
    dqRules: 'Every invoice line has a supplier that exists in the supplier master and a positive amount.',
    terms: ['payment-type', 'supplier'],
    draft: null,
    approved: { version: 1, by: 'Marcus Lee', at: 'Nov 14', snapshot: { golden: snapshotOf(INVOICE_V1, 'Elena Rossi'), dqRules: 'Every invoice line has a supplier that exists in the supplier master and a positive amount.', terms: ['payment-type', 'supplier'] } },
    sync: [
      { id: 'COL', status: 'succeeded', written: 9, at: 'Nov 14' },
      { id: 'UC', status: 'succeeded', written: 9, at: 'Nov 14' },
      { id: 'PV', status: 'unavailable' },
    ],
    marketplace: { accessPolicy: 'Procurement · internal readers', publishedVersion: 1 },
  }),
  SPEND_CUBE: base('SPEND_CUBE', 'Marcus Lee', SPEND_V1, {
    dqRules: 'Spend totals per month match the ledger within 0.5%; every row has a supplier and a category.',
    terms: ['supplier'],
    draft: null,
    approved: { version: 1, by: 'Marcus Lee', at: 'Dec 12', snapshot: { golden: snapshotOf(SPEND_V1, 'Sarah Chen'), dqRules: 'Spend totals per month match the ledger within 0.5%; every row has a supplier and a category.', terms: ['supplier'] } },
    sync: [
      { id: 'COL', status: 'failed', written: 0, at: 'Dec 12', errors: [{ field: 'All fields', message: 'Collibra API timed out after 30 s' }] },
      { id: 'UC', status: 'not_requested' },
      { id: 'PV', status: 'unavailable' },
    ],
  }),
};

/* ------------------------------------------------------------------ */
/* Glossary                                                            */
/* ------------------------------------------------------------------ */

export const SEED_TERMS: GlossaryTerm[] = [
  { id: 'loan-transaction', name: 'Loan Transaction', definition: 'A record of any financial movement related to a loan, including disbursement and repayment.', domain: 'Finance', steward: 'Elena Rossi', status: 'approved', synonyms: ['Loan Event'], related: ['Repayment'], extraLinks: ['LOAN_EVENTS'], columnHints: ['transaction_id'] },
  { id: 'principal-amount', name: 'Principal Amount', definition: 'The original sum borrowed, excluding interest, fees and penalties.', domain: 'Finance', steward: 'Arjun Patel', status: 'approved', synonyms: ['Principal', 'Loan Amount'], related: ['Interest Amount'], extraLinks: [], columnHints: ['principal_amt'] },
  { id: 'interest-amount', name: 'Interest Amount', definition: 'The cost of borrowing, calculated as a percentage of principal over time. Includes accrued and capitalised interest.', domain: 'Finance', steward: 'Arjun Patel', status: 'approved', synonyms: ['Interest', 'Finance Charge'], related: ['Principal Amount'], extraLinks: [], columnHints: ['interest_amt'] },
  { id: 'penalty-amount', name: 'Penalty Amount', definition: 'Fee charged when a loan payment is late or missed, as set by the delinquency policy.', domain: 'Finance', steward: 'Priya Nair', status: 'draft', synonyms: ['Late Fee', 'Delinquency Fee'], related: [], extraLinks: [], columnHints: ['penalty_amt'] },
  { id: 'outstanding-balance', name: 'Outstanding Balance', definition: 'Amount still owed on a loan at a point in time, including principal, interest and fees.', domain: 'Finance', steward: 'Priya Nair', status: 'approved', synonyms: ['OS Balance', 'Loan Balance'], related: [], extraLinks: ['RAW_LOANS_CSV'], columnHints: ['outstanding_bal'] },
  { id: 'customer', name: 'Customer', definition: 'An individual or legal entity holding one or more accounts or financial products with the bank. Identified by Customer ID and subject to KYC.', domain: 'Customer', steward: 'Sarah Chen', status: 'approved', synonyms: ['Client', 'Account Holder'], related: ['KYC Verified', 'Office ID'], extraLinks: ['EXT_CREDIT_BUREAU'], columnHints: ['customer_id'] },
  { id: 'office-id', name: 'Office ID', definition: 'Identifier for the physical or virtual branch where a customer relationship is held.', domain: 'Customer', steward: 'Marcus Lee', status: 'draft', synonyms: ['Branch Code', 'Location ID'], related: ['Customer'], extraLinks: [], columnHints: ['office_id'] },
  { id: 'transaction-type', name: 'Transaction Type', definition: 'Category describing the purpose of a financial transaction, for example disbursement, repayment or fee.', domain: 'Finance', steward: 'Elena Rossi', status: 'approved', synonyms: ['Txn Type', 'Event Type'], related: [], extraLinks: [], columnHints: ['transaction_type', 'event_type'] },
  { id: 'payment-type', name: 'Payment Type', definition: 'Method used to settle an obligation: ACH, wire, cheque, card or internal transfer.', domain: 'Procurement', steward: 'Arjun Patel', status: 'approved', synonyms: ['Pay Method'], related: [], extraLinks: [], columnHints: ['payment_method'] },
  { id: 'reversal-flag', name: 'Reversal Flag', definition: 'Marks whether a transaction was reversed due to error, fraud or customer request.', domain: 'Risk', steward: 'David Okafor', status: 'approved', synonyms: ['Is Reversed'], related: [], extraLinks: [], columnHints: ['reversal_ind', 'is_reversed'] },
  { id: 'repayment', name: 'Repayment', definition: 'An event where a borrower returns part or all of the amount owed on a loan.', domain: 'Finance', steward: 'Elena Rossi', status: 'approved', synonyms: ['Repay Event', 'Loan Payment'], related: ['Loan Transaction'], extraLinks: ['STG_PAYMENTS'], columnHints: ['repayment_amt'] },
  { id: 'supplier', name: 'Supplier', definition: 'A company that provides goods or services to the bank under an approved contract.', domain: 'Procurement', steward: 'Marcus Lee', status: 'approved', synonyms: ['Vendor'], related: ['Payment Type'], extraLinks: ['VENDOR_SPEND_DASH', 'ORDERS_STREAM'], columnHints: ['supplier_id', 'vendor_id'] },
  { id: 'risk-score', name: 'Risk Score', definition: 'A 0–100 indicator of credit, fraud or compliance risk, produced by an approved model.', domain: 'Risk', steward: 'David Okafor', status: 'approved', synonyms: ['Score', 'Risk Rating'], related: [], extraLinks: ['EXT_CREDIT_BUREAU'], columnHints: ['risk_score'] },
];

/* ------------------------------------------------------------------ */
/* Connections                                                         */
/* ------------------------------------------------------------------ */

export const SEED_CONNECTIONS: Connection[] = [
  { id: 'SF', name: 'Snowflake', kind: 'platform', status: 'connected', lastRun: '12 min ago' },
  { id: 'DB', name: 'Databricks', kind: 'platform', status: 'connected', lastRun: '1 h ago' },
  { id: 'S3', name: 'Amazon S3', kind: 'platform', status: 'connected', lastRun: '3 h ago' },
  { id: 'BQ', name: 'BigQuery', kind: 'platform', status: 'connected', lastRun: '1 h ago' },
  { id: 'KF', name: 'Kafka', kind: 'platform', status: 'connected', lastRun: '25 min ago' },
  { id: 'LK', name: 'Looker', kind: 'platform', status: 'connected', lastRun: '6 h ago' },
  { id: 'COL', name: 'Collibra', kind: 'catalog', status: 'connected', lastRun: '40 min ago', writeBack: 'read_write' },
  { id: 'UC', name: 'Databricks Unity Catalog', kind: 'catalog', status: 'connected', lastRun: '1 h ago', writeBack: 'read_write' },
  {
    id: 'PV',
    name: 'Microsoft Purview',
    kind: 'catalog',
    status: 'failed',
    lastRun: '2 h ago',
    writeBack: 'read_only',
    error: 'Sign-in token expired (HTTP 401). Descriptions from Purview are 2 hours old until this is fixed.',
  },
];

/* ------------------------------------------------------------------ */
/* Audit trail (newest first)                                          */
/* ------------------------------------------------------------------ */

export const SEED_AUDIT: AuditEvent[] = [
  { id: 'a-9', at: 'Today 09:12', by: 'System', action: 'registered', assetId: 'M22_LOAN_TRANSACTION', detail: 'Discovered in Snowflake: FINANCE.LOANS.M22_LOAN_TRANSACTION, 20 columns.' },
  { id: 'a-8', at: 'Dec 13 16:40', by: 'Marcus Lee', action: 'submitted', assetId: 'PAYMENTS_FACT', detail: 'Draft v3 sent for review to Arjun Patel.', version: 'draft v3' },
  { id: 'a-7', at: 'Dec 12 15:02', by: 'System', action: 'sync_partial', assetId: 'SPEND_CUBE', detail: 'Collibra: timed out after 30 s. 0 of 9 fields written.', version: 'v1' },
  { id: 'a-6', at: 'Dec 12 15:00', by: 'Marcus Lee', action: 'approved', assetId: 'SPEND_CUBE', detail: 'Certified v1.', version: 'v1' },
  { id: 'a-5', at: 'Dec 11 10:20', by: 'Arjun Patel', action: 'changes_requested', assetId: 'VENDOR_RISK', detail: 'Description is too thin; DQ rule needs business wording.', version: 'draft v1' },
  { id: 'a-4', at: 'Dec 9 14:05', by: 'Sarah Chen', action: 'submitted', assetId: 'CLAIMS_TRIAGE', detail: 'Draft v1 sent for review to Arjun Patel.', version: 'draft v1' },
  { id: 'a-3', at: 'Nov 28 11:15', by: 'Arjun Patel', action: 'approved', assetId: 'PAYMENTS_FACT', detail: 'Approved v2 and published to the Marketplace.', version: 'v2' },
  { id: 'a-2', at: 'Nov 20 09:40', by: 'Arjun Patel', action: 'approved', assetId: 'KYC_VERIFIED', detail: 'Certified v1.', version: 'v1' },
  { id: 'a-1', at: 'Nov 14 17:30', by: 'Marcus Lee', action: 'approved', assetId: 'INVOICE_FACT', detail: 'Certified v1.', version: 'v1' },
];

export const ACCESS_POLICIES = [
  'Finance · internal readers',
  'Risk · internal readers',
  'Customer · internal readers',
  'Procurement · internal readers',
  'All employees',
];
