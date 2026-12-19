import { afterEach, describe, expect, it, vi } from 'vitest'

import { handleStatusEvent, isMemoryRecallStatus } from './status'
import type { GatewayEventContext } from './types'

function statusContext(text: string, kind = 'lifecycle') {
  const updateSessionState = vi.fn((_id: string, updater: (state: { messages: unknown[] }) => unknown) =>
    updater({ messages: [] })
  )

  const payload = { kind, text } as GatewayEventContext['payload']

  const ctx: GatewayEventContext = {
    deps: {
      compactedTurnRef: { current: new Set<string>() },
      failAssistantMessage: vi.fn(),
      flushQueuedDeltas: vi.fn(),
      hydrateFromStoredSession: vi.fn(),
      queryClient: { invalidateQueries: vi.fn() },
      sessionStateByRuntimeIdRef: { current: new Map() },
      updateSessionState
    } as unknown as GatewayEventContext['deps'],
    event: { payload, session_id: 'sess-1', type: 'status.update' },
    explicitSid: 'sess-1',
    fromActiveSource: () => true,
    isActiveEvent: true,
    occurredAt: 1_700_000_100,
    payload,
    scheduleConfigRefresh: vi.fn(),
    sessionId: 'sess-1'
  }

  return { ctx, updateSessionState }
}

function systemText(updateSessionState: ReturnType<typeof statusContext>['updateSessionState']): string {
  const updater = updateSessionState.mock.calls[0]?.[1]

  const next = updater?.({ messages: [] }) as
    { messages: Array<{ parts: Array<{ text?: string }>; role: string }> } | undefined

  return next?.messages.find(message => message.role === 'system')?.parts[0]?.text ?? ''
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('desktop memory recall indicator', () => {
  it('shows the provider recall line in the transcript', () => {
    const { ctx, updateSessionState } = statusContext('💭 Hindsight — recalled 4 memories')

    expect(handleStatusEvent(ctx)).toBe(true)
    expect(systemText(updateSessionState)).toContain('Hindsight')
    expect(systemText(updateSessionState)).toContain('recalled 4 memories')
  })

  it('matches the singular and relevant-memory forms describe_recall emits', () => {
    expect(isMemoryRecallStatus('lifecycle', '💭 Hindsight — recalled 1 memory')).toBe(true)
    expect(isMemoryRecallStatus('lifecycle', '💭 Hindsight — recalled relevant memory')).toBe(true)
    expect(isMemoryRecallStatus('lifecycle', '🧠 Honcho — recalled 3 memories')).toBe(true)
  })

  it('does not turn the retain status into a transcript line', () => {
    const { ctx, updateSessionState } = statusContext('💭 Hindsight — saving to memory…')

    expect(handleStatusEvent(ctx)).toBe(true)
    expect(updateSessionState).not.toHaveBeenCalled()
  })

  it('ignores recall-shaped text that is not a lifecycle status', () => {
    expect(isMemoryRecallStatus('goal', '💭 Hindsight — recalled 4 memories')).toBe(false)
  })
})
