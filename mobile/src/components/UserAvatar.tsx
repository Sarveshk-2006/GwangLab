import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { COLORS, FONTS } from '../theme/tokens';
import { getUserInitials } from '../utils/avatar';

/**
 * Circular user avatar displaying a persisted profile picture with automatic
 * initials fallback when missing or if the image fails to load.
 */
export function UserAvatar({
  uri,
  name,
  size = 64,
  busy = false,
  style,
}: {
  uri?: string | null;
  name?: string | null;
  size?: number;
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [uri]);

  const showImage = Boolean(uri && uri.trim().length > 0 && !imgError);
  const fontSize = Math.round(size * 0.36);

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={name ? `${name}'s profile photo` : 'User profile photo'}
      style={[
        styles.circle,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
        },
        style,
      ]}
    >
      {showImage ? (
        <Image
          source={{ uri: uri! }}
          style={styles.img}
          resizeMode="cover"
          onError={() => setImgError(true)}
        />
      ) : (
        <Text style={[styles.initials, { fontSize }]}>{getUserInitials(name)}</Text>
      )}
      {busy ? (
        <View style={styles.overlay}>
          <ActivityIndicator size="small" color="#FFFFFF" />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    backgroundColor: COLORS.ivory,
    borderWidth: 2,
    borderColor: COLORS.deepAccent,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  img: {
    width: '100%',
    height: '100%',
  },
  initials: {
    fontFamily: FONTS.headingSemi,
    color: COLORS.deepAccent,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(73, 59, 61, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

