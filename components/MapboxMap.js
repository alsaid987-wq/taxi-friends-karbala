import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Mapbox, { MapView, Camera } from '@rnmapbox/maps';

const MAPBOX_ACCESS_TOKEN = process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN;

if (MAPBOX_ACCESS_TOKEN) {
  Mapbox.setAccessToken(MAPBOX_ACCESS_TOKEN);
}

export default function MapboxMap() {
  if (!MAPBOX_ACCESS_TOKEN) {
    return (
      <View style={[styles.container, styles.placeholder]}>
        <Text style={styles.message}>الخريطة جاهزة، بانتظار إعداد مفتاح Mapbox في إعدادات البناء.</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <MapView style={styles.map} styleURL={Mapbox.StyleURL.Street}>
        <Camera
          centerCoordinate={[44.024, 32.616]}
          zoomLevel={12}
        />
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    height: 280,
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: 10,
  },
  map: {
    flex: 1,
  },
  placeholder: {
    backgroundColor: '#e6eee8',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  message: {
    color: '#315b42',
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 24,
  },
});
