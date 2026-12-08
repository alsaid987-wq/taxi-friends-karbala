import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { WebView } from 'react-native-webview';
import * as Location from 'expo-location';

const KARBALA_CENTER = [44.024, 32.616];

const MAP_HTML = [
  '<!doctype html><html lang="ar"><head><meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">',
  '<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">',
  '<style>html,body,#map{height:100%;width:100%;margin:0;padding:0;background:#e6eee8}.leaflet-container{font-family:Arial,sans-serif}',
  '.taxi-pin-wrap{background:transparent;border:0}.taxi-pin{position:relative;width:20px;height:20px;border:3px solid #fff;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:bold;font-size:10px;box-shadow:0 2px 6px #555}.taxi-pin:after{content:"";position:absolute;top:14px;left:50%;transform:translateX(-50%);width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:13px solid currentColor;z-index:0}.taxi-pin span{position:relative;z-index:1}',
  '.pickup{background:#168447;color:#168447}.destination{background:#e0a600;color:#e0a600}.driver{background:#2375c9;color:#2375c9;width:22px;height:22px}',
  '#floatingPin{display:none;position:absolute;z-index:1000;left:50%;top:50%;transform:translate(-50%,-100%);pointer-events:none;width:24px;height:28px}',
  '#floatingPin .taxi-pin{width:20px;height:20px;background:#8b35c9;border:3px solid #fff;border-radius:50%;transform:none;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:bold;box-shadow:0 2px 7px #555}',
  '#floatingPin .taxi-pin:after{border-top-color:#8b35c9}',
  '#floatingPin .taxi-pin span{transform:none}',
  '.leaflet-control-attribution{font-size:10px}</style></head><body><div id="map"></div>',
  '<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script><script>',
  'var map=L.map("map",{zoomControl:true}).setView([32.616,44.024],12);',
  'L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap contributors"}).addTo(map);',
  'var floatingPin=document.createElement("div");floatingPin.id="floatingPin";floatingPin.innerHTML="<div class=\\"taxi-pin\\"><span></span></div>";document.getElementById("map").appendChild(floatingPin);',
  'window.currentSelectionTarget="pickup";',
  'var pickupMarker=null,destinationMarker=null,driverMarker=null,routeLine=null;',
  'function markerIcon(label,kind){return L.divIcon({className:"taxi-pin-wrap",html:"<div class=\\"taxi-pin "+kind+"\\"><span></span></div>",iconSize:[24,28],iconAnchor:[12,27]});}',
  'function setMarker(oldMarker,coordinate,label,kind){if(oldMarker){map.removeLayer(oldMarker);oldMarker=null;}if(coordinate&&coordinate.length>=2){oldMarker=L.marker([coordinate[1],coordinate[0]],{icon:markerIcon(label,kind)}).addTo(map);}return oldMarker;}',
  'window.setTaxiMapData=function(data){window.currentSelectionTarget=data.selectionTarget||null;floatingPin.style.display=(window.currentSelectionTarget==="destination"&&data.pickupCoordinate&&!data.destinationCoordinate)?"block":"none";pickupMarker=setMarker(pickupMarker,data.pickupCoordinate,"ب","pickup");destinationMarker=setMarker(destinationMarker,data.destinationCoordinate,"و","destination");driverMarker=setMarker(driverMarker,data.driverCoordinate,"س","driver");',
  'if(routeLine){map.removeLayer(routeLine);routeLine=null;}if(data.routeCoordinates&&data.routeCoordinates.length>1){routeLine=L.polyline(data.routeCoordinates.map(function(c){return [c[1],c[0]];}),{color:"#168447",weight:5,lineCap:"round"}).addTo(map);}',
  'map.invalidateSize();};',
  'map.on("click",function(event){if(window.currentSelectionTarget==="pickup"&&window.ReactNativeWebView){window.ReactNativeWebView.postMessage(JSON.stringify({type:"mapPress",coordinate:[event.latlng.lng,event.latlng.lat]}));}});',
  'window.confirmFloatingPin=function(){var center=map.getCenter();if(window.ReactNativeWebView){window.ReactNativeWebView.postMessage(JSON.stringify({type:"confirmCenter",coordinate:[center.lng,center.lat]}));}};',
  'window.centerTaxiMap=function(coordinate){if(coordinate&&coordinate.length===2){map.setView([coordinate[1],coordinate[0]],16,{animate:true});}};',
  'if(window.ReactNativeWebView){window.ReactNativeWebView.postMessage(JSON.stringify({type:"ready"}));}',
  '</script></body></html>'
].join('');

export default function OpenStreetMapMap({ selectionTarget, pickupCoordinate, destinationCoordinate, driverCoordinate, mapCenterCoordinate, onMapSelect, onRouteInfo, onCurrentLocation }) {
  const webViewRef = useRef(null);
  const [webReady, setWebReady] = useState(false);
  const [routeCoordinates, setRouteCoordinates] = useState([]);
  const [routeMessage, setRouteMessage] = useState('');
  const [locationMessage, setLocationMessage] = useState('');
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    let active = true;
    let timer = null;

    async function loadRoute() {
      if (!pickupCoordinate || !destinationCoordinate) {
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
        const url = 'https://router.project-osrm.org/route/v1/driving/' + start + ';' + end +
          '?overview=full&geometries=geojson';
        const response = await fetch(url, { headers: { 'User-Agent': 'FriendsTaxiKarbala/1.0' } });
        if (!response.ok) throw new Error('OSRM request failed: ' + response.status);
        const data = await response.json();
        const route = data.routes && data.routes[0];
        if (!route || !route.geometry || !route.geometry.coordinates) throw new Error('No route returned');
        if (!active) return;

        setRouteCoordinates(route.geometry.coordinates);
        setRouteMessage('');
        if (onRouteInfo) {
          onRouteInfo({
            distanceKm: (route.distance / 1000).toFixed(2),
            durationMinutes: Math.max(1, Math.round(route.duration / 60))
          });
        }
      } catch (error) {
        if (!active) return;
        setRouteCoordinates([]);
        setRouteMessage('تعذر حساب الطريق حالياً. يمكنك المحاولة بعد قليل.');
        if (onRouteInfo) onRouteInfo(null);
        console.log('OSRM route error:', error);
      }
    }

    if (pickupCoordinate && destinationCoordinate) {
      // Delay requests slightly so rapid map taps do not overload the public demo service.
      timer = setTimeout(loadRoute, 1100);
    } else {
      loadRoute();
    }

    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [pickupCoordinate, destinationCoordinate, onRouteInfo]);

  useEffect(() => {
    if (!webReady || !webViewRef.current || !mapCenterCoordinate) return;
    const payload = JSON.stringify(mapCenterCoordinate);
    webViewRef.current.injectJavaScript('window.centerTaxiMap(' + payload + '); true;');
  }, [webReady, mapCenterCoordinate]);

  useEffect(() => {
    if (!webReady || !webViewRef.current) return;
    const payload = JSON.stringify({
      pickupCoordinate,
      destinationCoordinate,
      driverCoordinate,
      routeCoordinates,
      selectionTarget
    });
    webViewRef.current.injectJavaScript('window.setTaxiMapData(' + payload + '); true;');
  }, [webReady, pickupCoordinate, destinationCoordinate, driverCoordinate, routeCoordinates, selectionTarget]);

  async function useCurrentLocation() {
    try {
      setLocating(true);
      setLocationMessage('جارٍ تحديد موقعك...');
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        setLocationMessage('لم تسمح للتطبيق باستخدام الموقع. فعّل الإذن من إعدادات الهاتف.');
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const coordinate = [position.coords.longitude, position.coords.latitude];
      if (onCurrentLocation) onCurrentLocation(coordinate);
      setLocationMessage('تم تحديد موقعك كنقطة انطلاق.');
    } catch (error) {
      setLocationMessage('تعذر تحديد موقعك. تأكد من تشغيل خدمة الموقع.');
      console.log('Current location error:', error);
    } finally {
      setLocating(false);
    }
  }

  function handleWebViewMessage(event) {
    try {
      const message = JSON.parse(event.nativeEvent.data);
      if (message.type === 'ready') setWebReady(true);
      if ((message.type === 'mapPress' || message.type === 'confirmCenter') && Array.isArray(message.coordinate) && onMapSelect) {
        onMapSelect(message.coordinate);
      }
    } catch (error) {
      console.log('Map message error:', error);
    }
  }

  return (
    <View style={styles.container}>
      <WebView
        ref={webViewRef}
        style={styles.map}
        originWhitelist={['*']}
        source={{ html: MAP_HTML }}
        javaScriptEnabled
        domStorageEnabled
        onMessage={handleWebViewMessage}
        onError={() => setRouteMessage('تعذر تحميل الخريطة. تحقق من اتصال الإنترنت.')}
      />
      {selectionTarget === 'destination' && pickupCoordinate && !destinationCoordinate ? (
        <View style={styles.confirmDestinationWrap}>
          <TouchableOpacity style={styles.confirmDestinationButton} onPress={() => webViewRef.current && webViewRef.current.injectJavaScript('window.confirmFloatingPin(); true;')}>
            <Text style={styles.locationButtonText}>تثبيت نقطة الوصول هنا</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.controls}>
          <TouchableOpacity style={styles.locationButton} onPress={useCurrentLocation} disabled={locating}>
            <Text style={styles.locationButtonText}>{locating ? 'جارٍ تحديد الموقع...' : 'استخدم موقعي الحالي كنقطة انطلاق'}</Text>
          </TouchableOpacity>
        </View>
      )}
      {!!locationMessage && <View style={styles.locationMessageBox}><Text style={styles.routeMessage}>{locationMessage}</Text></View>}
      {!!routeMessage && <View style={styles.routeMessageBox}><Text style={styles.routeMessage}>{routeMessage}</Text></View>}
      {!!selectionTarget && <View style={styles.hintBox}><Text style={styles.hintText}>{selectionTarget === 'pickup' ? 'انقر على الخريطة لوضع نقطة الانطلاق' : 'انقر على الخريطة لوضع الوجهة'}</Text></View>}
      <View style={styles.attribution}><Text style={styles.attributionText}>الخرائط: OpenStreetMap | المسارات: OSRM</Text></View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, width: '100%', height: '100%', backgroundColor: '#e6eee8' },
  map: { flex: 1, backgroundColor: '#e6eee8' },
  controls: { position: 'absolute', bottom: 28, left: 10, right: 10 },
  confirmDestinationWrap: { position: 'absolute', bottom: '44%', left: 10, right: 10, zIndex: 20 },
  confirmDestinationButton: { backgroundColor: '#8b35c9', borderRadius: 10, padding: 13, alignItems: 'center', elevation: 5 },
  locationButton: { backgroundColor: '#168447', borderRadius: 9, padding: 11, alignItems: 'center' },
  locationButtonText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  locationMessageBox: { position: 'absolute', bottom: 76, left: 10, right: 10, backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: 8, padding: 8 },
  hintBox: { position: 'absolute', top: 10, left: 10, right: 10, backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: 8, padding: 8 },
  hintText: { textAlign: 'center', color: '#234', fontWeight: 'bold' },
  routeMessageBox: { position: 'absolute', bottom: 76, left: 10, right: 10, backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: 8, padding: 8 },
  routeMessage: { textAlign: 'center', color: '#734', fontSize: 13 },
  attribution: { position: 'absolute', bottom: 3, left: 6, backgroundColor: 'rgba(255,255,255,0.85)', paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4 },
  attributionText: { color: '#333', fontSize: 9 }
});