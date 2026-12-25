'use client';

import React, { useMemo, useState } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { Activity } from 'lucide-react';
import type { DocumentItem, MindMapItem } from '@/types';

type PeriodKey = '7d' | '30d' | '90d';

interface ActivityChartProps {
  documents?: DocumentItem[];
  mindmaps?: MindMapItem[];
}

const THAI_DAYS = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
const THAI_MONTHS = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

const PERIOD_LABELS: { key: PeriodKey; label: string }[] = [
  { key: '7d', label: '7 วัน' },
  { key: '30d', label: '30 วัน' },
  { key: '90d', label: '90 วัน' },
];

function startOfLocalDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function buildBuckets(
  period: PeriodKey,
  documents: DocumentItem[],
  mindmaps: MindMapItem[]
): { day: string; docs: number; maps: number }[] {
  const now = new Date();
  const todayStart = startOfLocalDay(now);
  const DAY_MS = 24 * 60 * 60 * 1000;

  const docTimestamps = documents
    .map((d) => d.createdAtMs)
    .filter((ts): ts is number => typeof ts === 'number' && ts > 0);
  const mapTimestamps = mindmaps
    .map((m) => m.createdAtMs)
    .filter((ts): ts is number => typeof ts === 'number' && ts > 0);

  if (period === '7d') {
    const buckets: { day: string; start: number; end: number; docs: number; maps: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(todayStart - i * DAY_MS);
      buckets.push({
        day: THAI_DAYS[d.getDay()],
        start: d.getTime(),
        end: d.getTime() + DAY_MS,
        docs: 0,
        maps: 0,
      });
    }
    for (const ts of docTimestamps) {
      const b = buckets.find((item) => ts >= item.start && ts < item.end);
      if (b) b.docs += 1;
    }
    for (const ts of mapTimestamps) {
      const b = buckets.find((item) => ts >= item.start && ts < item.end);
      if (b) b.maps += 1;
    }
    return buckets.map(({ day, docs, maps }) => ({ day, docs, maps }));
  }

  if (period === '30d') {
    const buckets: { day: string; start: number; end: number; docs: number; maps: number }[] = [];
    for (let i = 3; i >= 0; i--) {
      const start = todayStart - (i * 7 + 6) * DAY_MS;
      const end = start + 7 * DAY_MS;
      buckets.push({
        day: `สัปดาห์ ${4 - i}`,
        start,
        end,
        docs: 0,
        maps: 0,
      });
    }
    for (const ts of docTimestamps) {
      const b = buckets.find((item) => ts >= item.start && ts < item.end);
      if (b) b.docs += 1;
    }
    for (const ts of mapTimestamps) {
      const b = buckets.find((item) => ts >= item.start && ts < item.end);
      if (b) b.maps += 1;
    }
    return buckets.map(({ day, docs, maps }) => ({ day, docs, maps }));
  }

  const buckets: { day: string; year: number; month: number; docs: number; maps: number }[] = [];
  for (let i = 2; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    buckets.push({
      day: THAI_MONTHS[d.getMonth()],
      year: d.getFullYear(),
      month: d.getMonth(),
      docs: 0,
      maps: 0,
    });
  }
  for (const ts of docTimestamps) {
    const dt = new Date(ts);
    const b = buckets.find(
      (item) => item.year === dt.getFullYear() && item.month === dt.getMonth()
    );
    if (b) b.docs += 1;
  }
  for (const ts of mapTimestamps) {
    const dt = new Date(ts);
    const b = buckets.find(
      (item) => item.year === dt.getFullYear() && item.month === dt.getMonth()
    );
    if (b) b.maps += 1;
  }
  return buckets.map(({ day, docs, maps }) => ({ day, docs, maps }));
}

export default function ActivityChart({
  documents = [],
  mindmaps = [],
}: ActivityChartProps) {
  const [period, setPeriod] = useState<PeriodKey>('7d');
  const data = useMemo(
    () => buildBuckets(period, documents, mindmaps),
    [period, documents, mindmaps]
  );

  return (
    <div className="gw-panel rounded-2xl p-5 sm:p-6 h-full flex flex-col justify-between">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-[var(--gw-accent-soft)] text-[var(--gw-accent)] border border-[var(--gw-border)] flex items-center justify-center shrink-0 mt-0.5">
            <Activity className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-bold text-[var(--gw-text)] text-base">
              สถิติการสร้างเอกสารและแผนผัง
            </h3>
            <p className="text-xs text-[var(--gw-text-muted)]">
              ข้อมูลการใช้งานจริงจากบัญชีของคุณบน Firestore
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3 flex-wrap">
          <div className="flex items-center gap-3 text-xs font-medium">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--gw-accent)]" />
              <span className="text-[var(--gw-text-muted)]">Mind Maps</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--gw-positive)]" />
              <span className="text-[var(--gw-text-muted)]">เอกสาร</span>
            </div>
          </div>

          <div
            className="gw-segment inline-flex items-center p-1 rounded-xl gap-1"
            role="tablist"
            aria-label="เลือกช่วงเวลา"
          >
            {PERIOD_LABELS.map((item) => {
              const active = period === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setPeriod(item.key)}
                  className={`cursor-pointer px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                    active
                      ? 'gw-segment-active'
                      : 'text-[var(--gw-text-muted)] hover:text-[var(--gw-text)]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="w-full h-[220px]">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="gwColorMaps" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--gw-accent)" stopOpacity={0.34} />
                <stop offset="95%" stopColor="var(--gw-accent)" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="gwColorDocs" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--gw-positive)" stopOpacity={0.26} />
                <stop offset="95%" stopColor="var(--gw-positive)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--gw-border)" vertical={false} />
            <XAxis
              dataKey="day"
              stroke="var(--gw-text-subtle)"
              fontSize={10}
              interval={0}
              padding={{ left: 6, right: 6 }}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              stroke="var(--gw-text-subtle)"
              fontSize={11}
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: 'rgba(var(--gw-surface-rgb), 0.95)',
                borderColor: 'var(--gw-border)',
                color: 'var(--gw-text)',
                borderRadius: '12px',
                fontSize: '12px',
                boxShadow: 'var(--gw-shadow)',
              }}
              labelStyle={{ color: 'var(--gw-text)', fontWeight: 600 }}
            />
            <Area
              type="monotone"
              dataKey="maps"
              name="Mind Maps"
              stroke="var(--gw-accent)"
              strokeWidth={2.5}
              fillOpacity={1}
              fill="url(#gwColorMaps)"
            />
            <Area
              type="monotone"
              dataKey="docs"
              name="เอกสาร"
              stroke="var(--gw-positive)"
              strokeWidth={2}
              strokeDasharray="4 4"
              fillOpacity={1}
              fill="url(#gwColorDocs)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
