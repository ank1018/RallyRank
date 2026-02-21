import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  type TextInputProps,
} from 'react-native';
import { colors } from '../theme/colors';

export type SuggestionItem = { label: string; isUnregistered: boolean };

type PlayerSuggestInputProps = {
  value: string;
  onChangeText: (text: string) => void;
  suggestions: SuggestionItem[];
  placeholder?: string;
  inputStyle?: object;
  /** Min characters before showing suggestions (e.g. 3 for match setup). Omit/0 = show on any input. */
  minCharsToShow?: number;
  /** When true, dropdown is shown; when user selects an item we don't steal focus */
  editable?: boolean;
  /** When true, wrapper has no bottom margin (for inline use in slots) */
  noMargin?: boolean;
} & Omit<TextInputProps, 'value' | 'onChangeText' | 'placeholder' | 'style'>;

const MAX_DROPDOWN_HEIGHT = 200;

export default function PlayerSuggestInput({
  value,
  onChangeText,
  suggestions,
  placeholder = 'Player ID / phone / name',
  inputStyle,
  minCharsToShow = 0,
  editable = true,
  noMargin = false,
  ...rest
}: PlayerSuggestInputProps) {
  const [showDropdown, setShowDropdown] = useState(false);
  const query = value.trim().toLowerCase();
  const enoughChars = minCharsToShow <= 0 || query.length >= minCharsToShow;

  const filtered = useMemo(() => {
    if (!query) return suggestions;
    return suggestions.filter((s) => s.label.toLowerCase().includes(query));
  }, [suggestions, query]);

  const showList = showDropdown && enoughChars && filtered.length > 0;

  const onSelect = (label: string) => {
    onChangeText(label);
    setShowDropdown(false);
  };

  return (
    <View style={[styles.wrapper, noMargin && styles.wrapperNoMargin]}>
      <TextInput
        value={value}
        onChangeText={(text) => {
          onChangeText(text);
          setShowDropdown(true);
        }}
        onFocus={() => setShowDropdown(true)}
        onBlur={() => setTimeout(() => setShowDropdown(false), 220)}
        placeholder={placeholder}
        placeholderTextColor={colors.ScoringTextSecondary}
        style={[styles.input, inputStyle]}
        editable={editable}
        {...rest}
      />
      {showList && (
        <View style={styles.dropdown} collapsable={false}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            nestedScrollEnabled
            style={styles.dropdownScroll}
            contentContainerStyle={styles.dropdownContent}
          >
            {filtered.map((item, i) => (
              <TouchableOpacity
                key={`${item.label}-${i}`}
                style={styles.suggestionRow}
                onPress={() => onSelect(item.label)}
                activeOpacity={0.7}
              >
                <Text style={styles.suggestionLabel} numberOfLines={1}>
                  {item.label}
                </Text>
                {item.isUnregistered && (
                  <Text style={styles.unregisteredBadge}>unregistered</Text>
                )}
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { position: 'relative', marginBottom: 12 },
  wrapperNoMargin: { marginBottom: 0 },
  input: {
    backgroundColor: colors.ScoringCourt,
    borderRadius: 10,
    padding: 14,
    fontSize: 16,
    color: colors.ScoringTextPrimary,
  },
  dropdown: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 52,
    backgroundColor: colors.ScoringSurface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.ScoringCourt,
    maxHeight: MAX_DROPDOWN_HEIGHT,
    zIndex: 1000,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  dropdownScroll: { maxHeight: MAX_DROPDOWN_HEIGHT },
  dropdownContent: { paddingVertical: 6, paddingHorizontal: 4 },
  suggestionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 12,
    gap: 8,
  },
  suggestionLabel: {
    flex: 1,
    fontSize: 15,
    color: colors.ScoringTextPrimary,
  },
  unregisteredBadge: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.Error,
  },
});
