import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext.jsx';
import { fetchReceiptHistory, voidReceipt } from '../api/stockReceipts.js';

const STATUS_STYLES = {
  PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
  APPROVED: 'bg-green-50 text-green-700 border-green-200',
  REJECTED: 'bg-red-50 text-red-700 border-red-200',
  VOIDED: 'bg-slate-100 text-slate-500 border-slate-200',
};

function errorMessage(error, fallback) {
  return error?.response?.data?.message || fallback;
}

// Authorization/filtering (all shops for OWNER, only assigned shops for
// everyone else) is enforced server-side — this page just renders whatever
// GET /api/stock-receipts returns for the current user.
export function ReceiptHistoryPage() {
  const { user } = useAuth();
  const isOwner = user?.role === 'OWNER';
  const queryClient = useQueryClient();
  const [voidingId, setVoidingId] = useState(null);
  const [voidReason, setVoidReason] = useState('');

  const historyQuery = useQuery({
    queryKey: ['stockReceipts', 'history'],
    queryFn: () => fetchReceiptHistory(),
  });

  const voidMutation = useMutation({
    mutationFn: ({ id, reason }) => voidReceipt(id, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['stockReceipts'] });
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      setVoidingId(null);
      setVoidReason('');
    },
  });

  if (historyQuery.isLoading) {
    return <p className="text-sm text-slate-500">Loading receipt history...</p>;
  }
  if (historyQuery.isError) {
    return <p className="text-sm text-red-600">Failed to load receipt history.</p>;
  }

  const receipts = historyQuery.data || [];

  return (
    <div className="space-y-3">
      <h1 className="text-lg font-semibold text-slate-900">Stock receipt history</h1>

      {voidMutation.isError && (
        <p className="text-sm text-red-600">{errorMessage(voidMutation.error, 'Could not void that receipt.')}</p>
      )}

      {receipts.length === 0 && <p className="text-sm text-slate-500">No stock receipts yet.</p>}

      {receipts.map((receipt) => (
        <div key={receipt._id} className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
          <div className="flex items-center justify-between">
            <span className="font-medium text-slate-900">{receipt.shopId?.name}</span>
            <span
              className={`rounded-full border px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[receipt.status]}`}
            >
              {receipt.status}
            </span>
          </div>
          <p className="text-xs text-slate-500">
            {receipt.productId?.name} · {receipt.quantity} {receipt.productId?.unit}
          </p>
          <p className="text-xs text-slate-400">
            Reported by {receipt.receivedBy?.name} · {new Date(receipt.receivedAt).toLocaleString()}
          </p>
          {receipt.status === 'REJECTED' && receipt.rejectionReason && (
            <p className="text-xs text-red-600">Reason: {receipt.rejectionReason}</p>
          )}
          {receipt.status === 'VOIDED' && receipt.voidReason && (
            <p className="text-xs text-slate-500">Voided: {receipt.voidReason}</p>
          )}

          {isOwner && receipt.status === 'APPROVED' && voidingId !== receipt._id && (
            <button
              type="button"
              onClick={() => {
                setVoidingId(receipt._id);
                setVoidReason('');
              }}
              className="text-xs font-medium text-red-600 underline"
            >
              Void this receipt
            </button>
          )}

          {voidingId === receipt._id && (
            <div className="space-y-2 border-t border-slate-100 pt-2">
              <p className="text-xs text-slate-500">
                This reverses the {receipt.quantity} {receipt.productId?.unit} it added to stock — it
                won&apos;t delete the original record, so both stay visible in history.
              </p>
              <input
                type="text"
                placeholder="Reason for voiding (e.g. entered twice, never delivered)"
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={!voidReason.trim() || voidMutation.isPending}
                  onClick={() => voidMutation.mutate({ id: receipt._id, reason: voidReason })}
                  className="flex-1 rounded-md bg-red-600 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
                >
                  {voidMutation.isPending ? 'Voiding...' : 'Confirm void'}
                </button>
                <button
                  type="button"
                  onClick={() => setVoidingId(null)}
                  className="flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-700"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
