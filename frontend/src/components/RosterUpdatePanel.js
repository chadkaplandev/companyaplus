import React, { useEffect, useState, useCallback } from 'react';
import { Check, X } from 'lucide-react';
import { apiFetch } from '../api';
import { fullName } from '../helpers';
import { Field, inputClass } from './ui';
import {
  EDITABLE_FIELDS,
  FIELD_LABELS,
  buildApplyPayload,
  canApprove,
  chooseMember,
  counts,
  decide,
  diffRows,
  initItems,
  removeField,
  setField,
  visibleFlags
} from '../intakeHelpers';

const TYPE_STYLE = {
  add: { label: 'Add member', badge: 'bg-green-100 text-green-700' },
  update: { label: 'Update member', badge: 'bg-blue-100 text-blue-700' },
  remove: { label: 'Remove member', badge: 'bg-red-100 text-red-700' }
};

const EXAMPLE = 'Priya Shah joined, priya@example.com\nAlex Rivera left the group';

const when = (iso) =>
  new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

function FlagList({ flags }) {
  if (flags.length === 0) return null;
  return (
    <ul className="space-y-1">
      {flags.map((f, i) => (
        <li
          key={i}
          className={`text-sm rounded-lg px-3 py-2 ${f.blocking ? 'bg-amber-50 text-amber-800 border border-amber-200' : 'bg-gray-50 text-gray-600 border border-gray-200'}`}
        >
          <span className="font-medium">{f.blocking ? 'Needs your attention: ' : 'Note: '}</span>
          {f.reason}
        </li>
      ))}
    </ul>
  );
}

function ChangeCard({ item, members, onChange }) {
  const [editing, setEditing] = useState(false);
  const [addKey, setAddKey] = useState('');
  const style = TYPE_STYLE[item.type];
  const flags = visibleFlags(item, members);
  const approvable = canApprove(item, members);
  const rows = diffRows(item);
  const needsMember = (item.type === 'update' || item.type === 'remove') && !item.memberId;
  const ambiguous = (item.flags || []).find((f) => f.code === 'ambiguous_name');
  const chosen = item.memberId ? members.find((m) => m.id === item.memberId) : null;

  const border =
    item.decision === 'approved' ? 'border-green-400' : item.decision === 'rejected' ? 'border-gray-300 opacity-60' : 'border-gray-200';

  const pick = (id) => {
    const m = members.find((x) => x.id === id);
    if (m) onChange(chooseMember(item, m));
  };

  const fieldKeys = item.type === 'add'
    ? EDITABLE_FIELDS
    : Object.keys(item.fields);
  const addable = EDITABLE_FIELDS.filter((k) => !Object.keys(item.fields).includes(k));

  return (
    <div className={`border-2 ${border} rounded-xl p-4 space-y-3`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${style.badge}`}>{style.label}</span>
          <h3 className="font-semibold text-gray-800">{item.memberName || '(no name found)'}</h3>
          {item.decision === 'approved' && <span className="text-xs text-green-700 font-medium">Approved</span>}
          {item.decision === 'rejected' && <span className="text-xs text-gray-500 font-medium">Rejected</span>}
        </div>
      </div>

      <FlagList flags={flags} />

      {item.unmapped && (
        <p className="text-sm text-gray-600">
          <span className="font-medium">Also mentioned (no matching field, so nothing will be saved for it):</span> {item.unmapped}
        </p>
      )}

      {needsMember && (
        <div className="space-y-2">
          {ambiguous && (
            <div className="space-y-1">
              <p className="text-sm font-medium text-gray-700">Which one?</p>
              {ambiguous.candidates.map((c) => (
                <label key={c.id} className="flex items-center gap-2 text-sm cursor-pointer">
                  <input type="radio" name={`pick-${item.id}`} onChange={() => pick(c.id)} />
                  <span>{c.name}</span>
                  <span className="text-gray-400">{c.email}</span>
                </label>
              ))}
            </div>
          )}
          <Field label={ambiguous ? 'Or choose any member' : 'Choose a member (or reject this change)'}>
            <select value="" onChange={(e) => pick(e.target.value)} className={inputClass}>
              <option value="">Select a member…</option>
              {[...members]
                .sort((a, b) => fullName(a).localeCompare(fullName(b)))
                .map((m) => <option key={m.id} value={m.id}>{fullName(m)} ({m.email})</option>)}
            </select>
          </Field>
        </div>
      )}

      {!needsMember && item.type !== 'add' && chosen && item.chosenByAdmin && (
        <p className="text-sm text-gray-600">Applying to <span className="font-medium">{fullName(chosen)}</span> ({chosen.email}), chosen by you.</p>
      )}

      {rows.length > 0 && !editing && (
        <table className="w-full text-sm border border-gray-200 rounded-lg overflow-hidden">
          <thead className="bg-gray-50 text-gray-500 text-left">
            <tr>
              <th className="px-3 py-2 font-medium">Field</th>
              <th className="px-3 py-2 font-medium">Before</th>
              <th className="px-3 py-2 font-medium">After</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-t border-gray-100">
                <td className="px-3 py-2 text-gray-600 align-top">{r.label}</td>
                <td className="px-3 py-2 align-top whitespace-pre-line break-words">{r.before || <span className="text-gray-300">empty</span>}</td>
                <td className={`px-3 py-2 align-top whitespace-pre-line break-words ${r.removed ? 'text-red-600' : 'text-gray-900 font-medium'}`}>
                  {r.removed ? 'removed' : r.after || <span className="text-gray-400 font-normal">(cleared)</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {editing && item.type !== 'remove' && (
        <div className="space-y-3 bg-gray-50 rounded-lg p-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {fieldKeys.map((k) => (
              <Field key={k} label={FIELD_LABELS[k]}>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={item.fields[k] === undefined ? '' : item.fields[k]}
                    onChange={(e) => onChange(setField(item, k, e.target.value, chosen))}
                    className={inputClass}
                  />
                  {item.type === 'update' && (
                    <button type="button" title="Do not change this field" onClick={() => onChange(removeField(item, k))} className="text-gray-400 hover:text-red-600">
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </Field>
            ))}
          </div>
          {item.type === 'update' && addable.length > 0 && (
            <select
              value={addKey}
              onChange={(e) => {
                const k = e.target.value;
                setAddKey('');
                if (k) onChange(setField(item, k, '', chosen));
              }}
              className={inputClass}
            >
              <option value="">Add another field to change…</option>
              {addable.map((k) => <option key={k} value={k}>{FIELD_LABELS[k]}</option>)}
            </select>
          )}
          <p className="text-xs text-gray-500">Leave an optional field blank to clear it. Dates are YYYY-MM-DD.</p>
          <button type="button" onClick={() => setEditing(false)} className="text-sm text-indigo-600 hover:underline">Done editing</button>
        </div>
      )}

      <div className="flex flex-wrap gap-2 pt-1">
        {item.decision === 'pending' ? (
          <>
            <button
              disabled={!approvable}
              onClick={() => onChange(decide(item, 'approved'))}
              title={approvable ? '' : 'Resolve the items above first'}
              className="flex items-center gap-1 px-3 py-1.5 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Check className="w-4 h-4" /> Approve
            </button>
            {item.type !== 'remove' && (
              <button onClick={() => setEditing(!editing)} className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm hover:bg-gray-50">
                {editing ? 'Hide edit' : 'Edit'}
              </button>
            )}
            <button onClick={() => onChange(decide(item, 'rejected'))} className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm hover:bg-gray-50">
              Reject
            </button>
          </>
        ) : (
          <button onClick={() => onChange(decide(item, 'pending'))} className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm hover:bg-gray-50">
            Undo
          </button>
        )}
      </div>
    </div>
  );
}

export default function RosterUpdatePanel({ token, members, onApplied }) {
  const [text, setText] = useState('');
  const [status, setStatus] = useState('idle'); // 'idle' | 'finding' | 'review' | 'applying' | 'done'
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [source, setSource] = useState(null);
  const [items, setItems] = useState([]);
  const [outcome, setOutcome] = useState(null);
  const [audit, setAudit] = useState([]);
  const [aiConfigured, setAiConfigured] = useState(true);
  const [maxChars, setMaxChars] = useState(4000);

  const loadAudit = useCallback(async () => {
    try { setAudit(await apiFetch('/intake/audit?limit=10', { token })); } catch (e) { /* the log is optional on screen */ }
  }, [token]);

  useEffect(() => {
    apiFetch('/intake/status', { token })
      .then((s) => { setAiConfigured(s.aiConfigured); if (s.maxInputChars) setMaxChars(s.maxInputChars); })
      .catch(() => {});
    loadAudit();
  }, [token, loadAudit]);

  const find = async () => {
    setError('');
    setMessage('');
    setStatus('finding');
    try {
      const res = await apiFetch('/intake/propose', { method: 'POST', token, body: { text } });
      setSource(res.source);
      setItems(initItems(res.proposals));
      setMessage(res.message || '');
      setStatus('review');
    } catch (err) {
      setError(err.message);
      setStatus('idle');
    }
  };

  const updateItem = (next) => setItems((prev) => prev.map((i) => (i.id === next.id ? next : i)));

  const apply = async () => {
    setError('');
    setStatus('applying');
    try {
      const res = await apiFetch('/intake/apply', { method: 'POST', token, body: buildApplyPayload(source, items) });
      setOutcome(res);
      setStatus('done');
      await onApplied();
      loadAudit();
    } catch (err) {
      setError(err.message);
      setStatus('review');
    }
  };

  const reset = () => {
    setText('');
    setItems([]);
    setSource(null);
    setOutcome(null);
    setMessage('');
    setError('');
    setStatus('idle');
  };

  const c = counts(items);
  const nameFor = (id) => {
    const it = items.find((i) => i.id === id);
    return it ? `${TYPE_STYLE[it.type].label}: ${it.memberName || 'unnamed'}` : id;
  };

  return (
    <div className="bg-white rounded-xl shadow-sm p-6 space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-gray-800">Roster Update</h2>
        <p className="text-sm text-gray-600 mt-1">
          Paste a message about who joined, left or changed details. The AI suggests changes, and nothing is saved until you approve it.
          Everything below is checked again by the server before it is written.
        </p>
      </div>

      {!aiConfigured && (
        <div className="bg-amber-50 text-amber-800 text-sm p-3 rounded-lg border border-amber-200">
          The AI helper is not set up on this server. You can still add and edit members by hand on the Members tab.
        </div>
      )}

      {error && (
        <div className="bg-red-50 text-red-700 text-sm p-3 rounded-lg border border-red-100">{error}</div>
      )}

      {(status === 'idle' || status === 'finding') && (
        <div className="space-y-3">
          <Field label="Pasted update">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={EXAMPLE}
              maxLength={maxChars}
              className={`${inputClass} h-40`}
            />
          </Field>
          <div className="flex items-center justify-between text-xs text-gray-500">
            <span>Only this text is sent to the AI. Member details are never sent.</span>
            <span>{text.length} / {maxChars}</span>
          </div>
          <button
            onClick={find}
            disabled={status === 'finding' || !text.trim()}
            className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {status === 'finding' ? 'Finding changes…' : 'Find changes'}
          </button>
        </div>
      )}

      {(status === 'review' || status === 'applying') && (
        <div className="space-y-4">
          {items.length === 0 ? (
            <div className="bg-gray-50 text-gray-700 text-sm p-4 rounded-lg">{message || 'No roster changes were found in that text.'}</div>
          ) : (
            <>
              <p className="text-sm text-gray-600">
                {items.length} suggested change{items.length === 1 ? '' : 's'}. Review each one, then apply.
              </p>
              {items.map((it) => <ChangeCard key={it.id} item={it} members={members} onChange={updateItem} />)}
              <div className="sticky bottom-0 bg-white border-t pt-3 flex flex-wrap items-center gap-3">
                <button
                  onClick={apply}
                  disabled={status === 'applying' || (c.approved === 0 && c.rejected === 0)}
                  className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {status === 'applying' ? 'Applying…' : `Apply ${c.approved} approved change${c.approved === 1 ? '' : 's'}`}
                </button>
                <span className="text-xs text-gray-500">
                  {c.approved} approved, {c.rejected} rejected, {c.pending} undecided (undecided changes are left alone)
                </span>
              </div>
            </>
          )}
          <button onClick={reset} disabled={status === 'applying'} className="text-sm text-gray-500 hover:underline">Start over</button>
        </div>
      )}

      {status === 'done' && outcome && (
        <div className="space-y-3">
          <div className={`p-3 rounded-lg text-sm ${outcome.failed ? 'bg-amber-50 text-amber-800' : 'bg-green-50 text-green-700'}`}>
            {outcome.applied} applied, {outcome.rejected} rejected, {outcome.failed} could not be applied.
          </div>
          <ul className="text-sm text-gray-700 space-y-1">
            {outcome.results.map((r) => (
              <li key={r.id}>
                <span className="font-medium">{nameFor(r.id)}</span>: {r.status}{r.error ? ` (${r.error})` : ''}
              </li>
            ))}
          </ul>
          <button onClick={reset} className="px-4 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50">Done</button>
        </div>
      )}

      <div className="border-t pt-4">
        <h3 className="text-sm font-semibold text-gray-800 mb-2">Recent roster changes</h3>
        {audit.length === 0 ? (
          <p className="text-sm text-gray-400">Nothing has been changed through Roster Update yet.</p>
        ) : (
          <ul className="text-sm text-gray-700 space-y-1">
            {audit.map((a) => (
              <li key={a._id}>
                <span className="text-gray-400">{when(a.createdAt)}</span> · {a.status} {a.action} {a.memberName ? `· ${a.memberName}` : ''} · by {a.approvedByName || 'an admin'}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
