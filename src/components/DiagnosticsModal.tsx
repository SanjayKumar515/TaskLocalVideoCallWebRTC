import React, { useMemo, useState } from 'react';
import { FlatList, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import type { EventLogEntry } from '../types/p2p';
import { DocumentIcon } from './Icons';

interface Props {
  visible: boolean;
  logs: EventLogEntry[];
  onClose: () => void;
  onClear: () => void;
}

type FilterKey = 'all' | EventLogEntry['category'];

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'call', label: 'Call' },
  { key: 'connection', label: 'Conn' },
  { key: 'nsd', label: 'NSD' },
  { key: 'lifecycle', label: 'Lifecycle' },
  { key: 'error', label: 'Errors' },
];

export function DiagnosticsModal({ visible, logs, onClose, onClear }: Props) {
  const [filter, setFilter] = useState<FilterKey>('all');

  const filteredLogs = useMemo(() => {
    if (filter === 'all') return logs;
    return logs.filter(entry => entry.category === filter);
  }, [filter, logs]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <View style={styles.titleRow}>
            <View style={styles.iconBadge}>
              <DocumentIcon color={colors.primaryBright} />
            </View>
            <View>
              <Text style={styles.title}>Native Event Logs</Text>
              <Text style={styles.subtitle}>WebSocket, NSD, WebRTC & Lifecycle</Text>
            </View>
          </View>
          <View style={styles.actions}>
            <TouchableOpacity style={styles.pillBtn} onPress={onClear} activeOpacity={0.75}>
              <Text style={styles.pillBtnText}>Clear</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.pillBtn, styles.closeBtn]}
              onPress={onClose}
              activeOpacity={0.8}>
              <Text style={styles.closeBtnText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.filterRow}>
          {FILTERS.map(item => {
            const active = filter === item.key;
            return (
              <TouchableOpacity
                key={item.key}
                style={[styles.filterChip, active && styles.filterChipActive]}
                onPress={() => setFilter(item.key)}
                activeOpacity={0.75}>
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <FlatList
          data={filteredLogs}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>No Events Yet</Text>
              <Text style={styles.empty}>
                Start a Host server or Client discovery to inspect real-time signaling and lifecycle
                events.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.row}>
              <View style={styles.rowTop}>
                <Text
                  style={[
                    styles.catBadge,
                    item.category === 'error' ? styles.errorMeta : null,
                  ]}>
                  {item.category.toUpperCase()}
                </Text>
                <Text style={styles.timeText}>{item.timestamp}</Text>
              </View>
              <Text
                style={[
                  styles.msg,
                  item.category === 'error' ? styles.errorMsg : null,
                ]}>
                {item.message}
              </Text>
            </View>
          )}
        />
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: colors.infoSoft,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '800',
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 1,
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
  },
  pillBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.border,
  },
  closeBtn: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  pillBtnText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  closeBtnText: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '700',
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    paddingHorizontal: 18,
    paddingBottom: 12,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterChipActive: {
    backgroundColor: colors.infoSoft,
    borderColor: colors.primary,
  },
  filterText: {
    color: colors.textSecondary,
    fontSize: 11.5,
    fontWeight: '600',
  },
  filterTextActive: {
    color: colors.primaryBright,
  },
  list: {
    paddingHorizontal: 18,
    paddingBottom: 24,
    gap: 9,
  },
  emptyBox: {
    marginTop: 60,
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  empty: {
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: 6,
    fontSize: 13,
    lineHeight: 19,
  },
  row: {
    padding: 13,
    borderRadius: 16,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  catBadge: {
    color: colors.primaryBright,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  timeText: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  errorMeta: {
    color: colors.danger,
  },
  msg: {
    color: colors.text,
    fontSize: 13,
    marginTop: 4,
    lineHeight: 18,
  },
  errorMsg: {
    color: '#FCA5A5',
  },
});
