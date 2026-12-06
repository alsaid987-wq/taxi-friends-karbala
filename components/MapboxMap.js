import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import * as Location from 'expo-location';
import Mapbox, { MapView, Camera, PointAnnotation, ShapeSource, LineLayer } from '@rnmapbox/maps';

const MAPBOX_ACCESS_TOKEN = process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN;
const KARBALA_CENTER = [44.024, 32.616];

if (MAPBOX_ACCESS_TOKEN) {
  Mapbox.setAccessToken(MAPBOX_ACCESS_TOKEN);
}

export default function MapboxMap({ selectionTarget, pickupCoordinate, destinationCoordinate, driverCoordinate, onMapSelect, onRouteInfo, onCurrentLocation }) {
  const [routeCoordinates, setRouteCoordinates] = useState([]);
  const [routeMessage, setRouteMessage] = useState('');
  const [locationMessage, setLocationMessage] = useState('');
  const [locating, setLocating] = useState(false);

  async function useCurrentLocation() {
    try {
      setLocating(true);
      setLocationMessage('جارٍ تحديد موقعك...');
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        setLocationMessage('لم تسمح للتطبيق باستخدام الموقع. يمكنك تفعيل الإذن من إعدادات الهاتف.');
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const coordinate = [position.coords.longitude, position.coords.latitude];
      if (onCurrentLocation) onCurrentLocation(coordinate);
      setLocationMessage('تم تحديد موقعك كنقطة انطلاق.');
    } catch (error) {
      setLocationMessage('تعذر تحديد الموقع. تأكد من تشغيل خدمة الموقع في الهاتف.');
      console.log('Current location error:', error);
    } finally {
      setLocating(false);
    }
  }

  useEffect(() => {
    let active = true;

    async function loadRoute() {
      if (!MAPBOX_ACCESS_TOKEN || !pickupCoordinate || !destinationCoordinate) {
        setRouteCoordinates([]);
        setRouteMessage('');
        if (onRouteInfo) onRouteInfo(null);
        return;
      }

      setRouteMessage('جارٍ حساب المسار عبر الطريق...');
      if (onRouteInfo) onRouteInfo(null);

      try {
        const start = pickupCoordinate.join(',');
        const end = destinationCoordinate.join(',');
        const url = 'https://api.mapbox.com/directions/v5/mapbox/driving/' + start + ';' + end +
          '?overview=full&geometries=geojson&access_token=' + MAPBOX_ACCESS_TOKEN;
        const response = await fetch(url);
        if (!response.ok) throw new Error('Directions request failed: ' + response.status);
        const data = await response.json();
        const route = data.routes && data.routes[0];
        if (!route || !route.geometry || !route.geometry.coordinates) throw new Error('No route returned');

        if (!active) return;
        setRouteCoordinates(route.geometry.coordinates);
        setRouteMessage('');
        if (onRouteInfo) {
          onRouteInfo({
            distanceKm: (route.distance / 1000).toFixed(2),
            durationMinutes: Math.max(1, Math.round(route.duration / 60)),
          });
        }
      } catch (error) {
        if (!active) return;
        setRouteCoordinates([]);
        setRouteMessage('تعذر حساب المسار الآن. تحقق من اتصال الإنترنت أو توفر خدمة الاتجاهات.');
        if (onRouteInfo) onRouteInfo(null);
        console.log('Mapbox directions error:', error);
      }
    }

    loadRoute();
    return () => { active = false; };
  }, [pickupCoordinate, destinationCoordinate, onRouteInfo]);

  function handleMapPress(feature) {
    const coordinate = feature && feature.geometry && feature.geometry.coordinates;
    if (!coordinate || coordinate.length < 2 || !onMapSelect) return;
    onMapSelect([coordinate[0], coordinate[1]]);
  }

  if (!MAPBOX_ACCESS_TOKEN) {
    return (
      <View style={[styles.container, styles.placeholder]}>
        <Text style={styles.message}>الخريطة بانتظار إعداد مفتاح Mapbox في إعدادات البناء.</Text>
      </View>
    );
  }

  const routeShape = routeCoordinates.length > 1 ? {
    type: 'Feature',
    properties: {},
    geometry: { type: 'LineString', coordinates: routeCoordinates },
  } : null;

  return (
    <View style={styles.container}>
      <MapView style={styles.map} styleURL={Mapbox.StyleURL.Street} onPress={handleMapPress}>
        <Camera
          key={driverCoordinate ? driverCoordinate.join(',') : 'default-camera'}
          centerCoordinate={driverCoordinate || pickupCoordinate || destinationCoordinate || KARBALA_CENTER}
          zoomLevel={driverCoordinate || pickupCoordinate || destinationCoordinate ? 15 : 12}
        />
        {routeShape && (
          <ShapeSource id="taxi-route-source" shape={routeShape}>
            <LineLayer id="taxi-route-line" style={{ lineColor: '#168447', lineWidth: 5, lineCap: 'round', lineJoin: 'round' }} />
          </ShapeSource>
        )}
        {pickupCoordinate && (
          <PointAnnotation id="taxi-pickup" coordinate={pickupCoordinate}>
            <View style={styles.pickupMarker}><Text style={styles.markerText}>ب</Text></View>
          </PointAnnotation>
        )}
        {destinationCoordinate && (
          <PointAnnotation id="taxi-destination" coordinate={destinationCoordinate}>
            <View style={styles.destinationMarker}><Text style={styles.markerText}>و</Text></View>
          </PointAnnotation>
        )}
        {driverCoordinate && (
          <PointAnnotation id="taxi-driver" coordinate={driverCoordinate}>
            <View style={styles.driverMarker}><Text style={styles.markerText}>س</Text></View>
          </PointAnnotation>
        )}
      </MapView>
      <View style={styles.controls}>
        <TouchableOpacity style={styles.locationButton} onPress={useCurrentLocation} disabled={locating}>
          <Text style={styles.locationButtonText}>{locating ? 'جارٍ تحديد الموقع...' : 'استخدم موقعي الحالي كنقطة انطلاق'}</Text>
        </TouchableOpacity>
      </View>
      {!!locationMessage && <View style={styles.locationMessageBox}><Text style={styles.routeMessage}>{locationMessage}</Text></View>}
      {!!routeMessage && <View style={styles.routeMessageBox}><Text style={styles.routeMessage}>{routeMessage}</Text></View>}
      {!!selectionTarget && <View style={styles.hintBox}><Text style={styles.hintText}>{selectionTarget === 'pickup' ? 'انقر على الخريطة لوضع نقطة الانطلاق' : 'انقر على الخريطة لوضع الوجهة'}</Text></View>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: '100%', height: 320, borderRadius: 12, overflow: 'hidden', marginBottom: 10 },
  map: { flex: 1 },
  placeholder: { backgroundColor: '#e6eee8', alignItems: 'center', justifyContent: 'center', padding: 18 },
  message: { color: '#315b42', fontSize: 15, textAlign: 'center', lineHeight: 24 },
  pickupMarker: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#168447', borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  destinationMarker: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#e0a600', borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  driverMarker: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#2375c9', borderWidth: 3, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  markerText: { color: '#fff', fontSize: 15, fontWeight: 'bold' },
  controls: { position: 'absolute', bottom: 10, left: 10, right: 10 },
  locationButton: { backgroundColor: '#168447', borderRadius: 9, padding: 11, alignItems: 'center' },
  locationButtonText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  locationMessageBox: { position: 'absolute', bottom: 58, left: 10, right: 10, backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: 8, padding: 8 },
  hintBox: { position: 'absolute', top: 10, left: 10, right: 10, backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: 8, padding: 8 },
  hintText: { textAlign: 'center', color: '#234', fontWeight: 'bold' },
  routeMessageBox: { position: 'absolute', bottom: 10, left: 10, right: 10, backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: 8, padding: 8 },
  routeMessage: { textAlign: 'center', color: '#734', fontSize: 13 },
});
