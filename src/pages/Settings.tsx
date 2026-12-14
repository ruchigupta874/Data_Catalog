import { useStore } from '../store/store';
import { PageBody, Topbar } from '../components/layout/AppShell';
import { AssumptionChip, Button, Card, Chip, Label, PageTitle, TABLE, TD, TH } from '../components/ui';
import { RULES } from '../domain/completeness';
import { PERMISSIONS } from '../domain/permissions';
import { ROLE_LABEL } from '../domain/people';
import { REVIEW_SLA_DAYS } from '../config';
import type { Role } from '../domain/types';

const PERMISSION_LABEL: Record<keyof typeof PERMISSIONS, string> = {
  promote: 'Promote to a governance type',
  editDraft: 'Edit a draft (resolve, enrich)',
  submit: 'Submit for review',
  approve: 'Approve or request changes',
  syncAndPublish: 'Write back and publish to the Marketplace',
  linkTerms: 'Link glossary terms',
  proposeTerm: 'Propose a glossary term',
  reconnectSource: 'Reconnect a source',
  remind: 'Remind owners',
};

const ASSUMPTIONS: [string, string][] = [
  ['Who authors, submits, approves and publishes', 'Steward authors and submits; the asset owner approves; glossary terms go to their steward. See the table above.'],
  ['Governance types in release 1', 'Any type can be assigned; only Data Product goes through stages 2–6.'],
  ['Required fields and thresholds', 'The 9 fields and the thresholds on this page.'],
  ['Matching rules', 'Suggested from name, column overlap and owner; a steward always confirms.'],
  ['Connectors', 'Simulated: Snowflake, Databricks, S3, BigQuery, Kafka, Looker; Collibra and Unity read/write; Purview read only.'],
  ['Workflow builder', 'Predefined 6-stage workflow only.'],
  ['DQ and lineage', 'Read-only, from existing services; some assets show "not connected" on purpose.'],
  ['Marketplace', 'Eligible once approved and an access policy is set; publishing is a separate owner action.'],
  ['Contracts and asset SLAs', 'Out of release 1.'],
  ['Review SLA', `${REVIEW_SLA_DAYS} working days, flagged when overdue, not escalated.`],
  ['Glossary stage done when', 'At least 1 term linked; column mapping shows coverage only.'],
];

export function Settings() {
  const resetDemo = useStore((s) => s.resetDemo);
  const toast = useStore((s) => s.toast);
  const roles = Object.keys(ROLE_LABEL) as Role[];
  return (
    <>
      <Topbar crumbs={[{ label: 'Admin' }, { label: 'Settings' }]} />
      <PageBody>
        <PageTitle
          title="Settings"
          subtitle="Rules, approval routes and the open decisions this prototype assumes. Read-only here; they live in one place in the code so they're easy to change."
          actions={
            <Button
              onClick={() => {
                if (confirm('Reset all demo data to the start of the story?')) {
                  resetDemo();
                  toast('Demo data reset to the start of the story.', 'info');
                }
              }}
            >
              Reset demo data
            </Button>
          }
        />

        <Card className="flex flex-col gap-3 p-5">
          <span className="flex items-center gap-2">
            <h2 className="m-0 text-[15px] font-bold">Validation rules for Data Products</h2>
            <AssumptionChip />
          </span>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3">
            <div className="flex flex-col gap-1"><Label>Description</Label><b>At least {RULES.descriptionMin} characters</b></div>
            <div className="flex flex-col gap-1"><Label>DQ rule</Label><b>At least {RULES.dqRuleMin} characters</b></div>
            <div className="flex flex-col gap-1"><Label>Glossary terms</Label><b>At least {RULES.minTerms}</b></div>
            <div className="flex flex-col gap-1"><Label>Data owner</Label><b>A named person</b></div>
            <div className="flex flex-col gap-1"><Label>Completeness</Label><b>Valid fields ÷ 9 × 100; 100% to submit</b></div>
          </div>
        </Card>

        <div className="flex flex-col gap-2">
          <span className="flex items-center gap-2">
            <h2 className="m-0 text-[15px] font-bold">Approval routes and permissions</h2>
            <AssumptionChip />
          </span>
          <div className="overflow-x-auto">
            <table className={TABLE + ' min-w-[760px]'}>
              <thead>
                <tr>
                  <th scope="col" className={TH} style={{ width: '32%' }}>Action</th>
                  {roles.map((r) => (
                    <th key={r} scope="col" className={TH} style={{ width: '17%' }}>{ROLE_LABEL[r]}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(Object.keys(PERMISSIONS) as (keyof typeof PERMISSIONS)[]).map((k) => (
                  <tr key={k}>
                    <td className={TD}>{PERMISSION_LABEL[k]}</td>
                    {roles.map((r) => (
                      <td key={r} className={TD}>
                        {(PERMISSIONS[k] as readonly Role[]).includes(r) ? <Chip tone="ok">Yes</Chip> : <span className="text-xs text-muted">—</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="m-0 text-xs text-muted">Approve applies only to the asset's own Data Owner, so no single role is the approver for everything.</p>
        </div>

        <div className="flex flex-col gap-2">
          <h2 className="m-0 text-[15px] font-bold">Open decisions and the defaults used</h2>
          <div className="overflow-x-auto">
            <table className={TABLE + ' min-w-[760px]'}>
              <thead>
                <tr>
                  <th scope="col" className={TH} style={{ width: '5%' }}>#</th>
                  <th scope="col" className={TH} style={{ width: '33%' }}>Decision</th>
                  <th scope="col" className={TH} style={{ width: '62%' }}>Default in this prototype</th>
                </tr>
              </thead>
              <tbody>
                {ASSUMPTIONS.map(([d, v], i) => (
                  <tr key={d}>
                    <td className={TD}><b>{i + 1}</b></td>
                    <td className={TD}>{d}</td>
                    <td className={TD + ' text-ink-2'}>{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </PageBody>
    </>
  );
}
