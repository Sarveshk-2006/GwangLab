import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AI_REQUEST_TIMEOUT_MS, apiRequest } from '../src/api/client';
import { SpringPressable } from '../src/components/SvgIcons';
import { Card, Chip, ErrorState, LoadingState } from '../src/components/UI';
import { COLORS, FONTS, RADII, SPACING } from '../src/theme/tokens';

interface ChatMsg {
  _id: string;
  role: 'user' | 'assistant';
  content: string;
  aiSource?: 'gemini' | 'fallback';
}

const SUGGESTED_QUESTIONS = [
  'Why is my T-zone shinier than my U-zone?',
  'Which K-beauty ingredients suit my sensitivities?',
  'How should I layer toner, essence, and serum?',
  'What can I adjust in my evening routine?',
];

export default function ChatScreen() {
  const scrollRef = useRef<ScrollView>(null);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [lastFailedMsg, setLastFailedMsg] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setError('');
    try {
      const res = await apiRequest<{ messages: ChatMsg[] }>('/ai/chat/history');
      setMessages(res.messages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load chat history');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    if (messages.length > 0 || sending) {
      const t = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
      return () => clearTimeout(t);
    }
  }, [messages.length, sending]);

  async function sendMessage(textToSend?: string) {
    const msg = (textToSend ?? input).trim();
    if (!msg || sending) return;
    setError('');
    setLastFailedMsg(null);
    if (!textToSend) setInput('');
    setSending(true);

    try {
      const res = await apiRequest<{
        userMessage: ChatMsg;
        assistantMessage: ChatMsg;
        aiSource?: 'gemini' | 'fallback';
        fallbackUsed?: boolean;
      }>('/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ message: msg }),
        timeoutMs: AI_REQUEST_TIMEOUT_MS,
      });
      const assistantMsg: ChatMsg = {
        ...res.assistantMessage,
        aiSource: res.aiSource ?? (res.fallbackUsed ? 'fallback' : undefined),
      };
      setMessages((prev) => [...prev, res.userMessage, assistantMsg]);
    } catch (err) {
      setLastFailedMsg(msg);
      setError(err instanceof Error ? err.message : 'AI assistant is temporarily unavailable');
    } finally {
      setSending(false);
    }
  }

  async function handleClear() {
    Alert.alert('Clear Chat History', 'Remove all past messages with GwangLab AI?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiRequest('/ai/chat/history', { method: 'DELETE' });
            setMessages([]);
          } catch (err) {
            Alert.alert(
              'Clear Error',
              err instanceof Error ? err.message : 'Could not clear chat history.'
            );
          }
        },
      },
    ]);
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: COLORS.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 84 : 0}
    >
      <View style={styles.topBar}>
        <Text style={styles.disclosure}>
          Uses your profile, latest scan scores & routines (never raw photos). Cosmetic guidance
          only.
        </Text>
        {messages.length > 0 && (
          <Pressable onPress={handleClear}>
            <Text style={styles.clearText}>Clear</Text>
          </Pressable>
        )}
      </View>

      {loading ? (
        <LoadingState message="Loading conversation..." />
      ) : (
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        >
          {messages.length === 0 && (
            <Card style={styles.welcomeCard}>
              <Text style={styles.welcomeTitle}>Ask GwangLab AI</Text>
              <Text style={styles.welcomeSub}>
                Ask about your scan metrics, K-beauty ingredients, or routine order. Try a
                suggestion below:
              </Text>
              <View style={styles.suggestions}>
                {SUGGESTED_QUESTIONS.map((q) => (
                  <Chip key={q} label={q} onPress={() => sendMessage(q)} />
                ))}
              </View>
            </Card>
          )}

          {messages.map((m) => (
            <View
              key={m._id}
              style={[
                styles.bubble,
                m.role === 'user' ? styles.userBubble : styles.assistantBubble,
              ]}
            >
              {m.role === 'assistant' && m.aiSource === 'fallback' ? (
                <View style={styles.fallbackPill}>
                  <Text style={styles.fallbackPillText}>Standard K-Beauty guide (AI busy)</Text>
                </View>
              ) : null}
              <Text
                style={[
                  styles.bubbleText,
                  m.role === 'user' && { color: '#FFFFFF' },
                ]}
              >
                {m.content}
              </Text>
            </View>
          ))}

          {sending && (
            <View style={[styles.bubble, styles.assistantBubble]}>
              <Text style={styles.bubbleText}>Thinking...</Text>
            </View>
          )}

          {error ? (
            <ErrorState
              message={error}
              onRetry={lastFailedMsg ? () => sendMessage(lastFailedMsg) : loadHistory}
            />
          ) : null}
        </ScrollView>
      )}

      <View style={styles.inputBar}>
        <TextInput
          style={styles.input}
          value={input}
          onChangeText={setInput}
          placeholder="Ask about your skin or routine..."
          placeholderTextColor="#9D8D90"
          editable
          multiline
          cursorColor={COLORS.deepAccent}
          selectionColor={COLORS.blush}
        />
        <SpringPressable
          accessibilityLabel="Send message"
          onPress={() => sendMessage()}
          disabled={sending || !input.trim()}
          scaleTo={0.92}
          style={[styles.sendBtn, (!input.trim() || sending) && { opacity: 0.5 }]}
        >
          <Ionicons name="send" size={18} color="#FFFFFF" />
        </SpringPressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    backgroundColor: COLORS.aiAccent,
    gap: 10,
  },
  disclosure: { flex: 1, fontFamily: FONTS.body, fontSize: 11, color: COLORS.aiText },
  clearText: { fontFamily: FONTS.bodySemi, fontSize: 12, color: COLORS.deepAccent },
  scroll: { padding: SPACING.md, gap: 10, paddingBottom: 24 },
  welcomeCard: { gap: 10 },
  welcomeTitle: { fontFamily: FONTS.headingSemi, fontSize: 20, color: COLORS.textPrimary },
  welcomeSub: { fontFamily: FONTS.body, fontSize: 13, color: COLORS.textSecondary, lineHeight: 19 },
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bubble: {
    maxWidth: '86%',
    padding: 12,
    borderRadius: RADII.md,
  },
  userBubble: {
    alignSelf: 'flex-end',
    backgroundColor: COLORS.deepAccent,
  },
  assistantBubble: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  bubbleText: { fontFamily: FONTS.body, fontSize: 14, lineHeight: 20, color: COLORS.textPrimary },
  fallbackPill: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.aiAccent,
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginBottom: 6,
  },
  fallbackPillText: { fontFamily: FONTS.bodySemi, fontSize: 10, color: COLORS.aiText },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    padding: SPACING.md,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  input: {
    flex: 1,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: 44,
    maxHeight: 100,
    fontFamily: FONTS.body,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.deepAccent,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
