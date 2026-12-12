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
  '.taxi-pin-wrap{background:transparent;border:0}.taxi-pin{position:relative;width:14px;height:14px;border:2px solid #fff;border-radius:50%;display:block;color:#fff;box-shadow:0 2px 6px #555}.taxi-pin:after{content:"";position:absolute;left:50%;top:9px;transform:translateX(-50%);width:4px;height:17px;background:currentColor;border-radius:0 0 3px 3px;clip-path:polygon(0 0,100% 0,100% 82%,50% 100%,0 82%);z-index:0}.taxi-pin span{display:none}',
  '.pickup{background:#168447;color:#168447}.destination{background:#e0a600;color:#e0a600}.driver{background:#2375c9;color:#2375c9;width:14px;height:14px}',
  '#floatingPin{display:none;position:absolute;z-index:1000;left:50%;top:50%;transform:translate(-50%,-100%);pointer-events:auto;cursor:pointer;width:18px;height:36px}',
  '#floatingPin .taxi-pin{width:14px;height:14px;background:#8b35c9;border:2px solid #fff;border-radius:50%;transform:none;display:block;color:#8b35c9;box-shadow:0 2px 7px #555}',
  '#floatingPin .taxi-pin:after{top:9px;width:5px;height:27px;background:#8b35c9;clip-path:polygon(0 0,100% 0,100% 82%,50% 100%,0 82%)}',
  '#floatingPin .taxi-pin span{display:none}',
  '.leaflet-control-attribution{font-size:10px}</style></head><body><div id="map"></div>',
  '<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script><script>',
  'var map=L.map("map",{zoomControl:true}).setView([32.616,44.024],12);',
  'L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap contributors"}).addTo(map);',
  'var floatingPin=document.createElement("div");floatingPin.id="floatingPin";floatingPin.innerHTML="<div class=\\"taxi-pin\\"><span></span></div>";floatingPin.addEventListener("click",function(){window.confirmFloatingPin();});document.getElementById("map").appendChild(floatingPin);',
  'window.currentSelectionTarget="pickup";',
  'var pickupMarker=null,destinationMarker=null,driverMarker=null,routeLine=null,userLocationMarker=null;',
  'function markerIcon(label,kind){return L.divIcon({className:"taxi-pin-wrap",html:"<div class=\\"taxi-pin "+kind+"\\"><span></span></div>",iconSize:[18,36],iconAnchor:[9,35]});}',
  'function setMarker(oldMarker,coordinate,label,kind){if(oldMarker){map.removeLayer(oldMarker);oldMarker=null;}if(coordinate&&coordinate.length>=2){oldMarker=L.marker([coordinate[1],coordinate[0]],{icon:markerIcon(label,kind)}).addTo(map);}return oldMarker;}',
  'window.setTaxiMapData=function(data){window.currentSelectionTarget=data.selectionTarget||null;floatingPin.style.display=((window.currentSelectionTarget==="pickup"&&!data.pickupCoordinate)||(window.currentSelectionTarget==="destination"&&data.pickupCoordinate&&!data.destinationCoordinate))?"block":"none";pickupMarker=setMarker(pickupMarker,data.pickupCoordinate,"ب","pickup");destinationMarker=setMarker(destinationMarker,data.destinationCoordinate,"و","destination");driverMarker=setMarker(driverMarker,data.driverCoordinate,"س","driver");',
  'if(routeLine){map.removeLayer(routeLine);routeLine=null;}if(data.routeCoordinates&&data.routeCoordinates.length>1){routeLine=L.polyline(data.routeCoordinates.map(function(c){return [c[1],c[0]];}),{color:"#168447",weight:5,lineCap:"round"}).addTo(map);}',
  'if(data.driverCoordinate&&data.pickupCoordinate){map.fitBounds([[data.driverCoordinate[1],data.driverCoordinate[0]],[data.pickupCoordinate[1],data.pickupCoordinate[0]]],{padding:[55,55],maxZoom:16});}',
  'map.invalidateSize();};',
  'map.on("click",function(event){map.panTo(event.latlng,{animate:true});});',
  'window.showUserLocation=function(coordinate){if(!coordinate||coordinate.length!==2)return;var ll=[coordinate[1],coordinate[0]];if(userLocationMarker)map.removeLayer(userLocationMarker);userLocationMarker=L.circleMarker(ll,{radius:8,color:"#ffffff",weight:3,fillColor:"#168bff",fillOpacity:1}).addTo(map);map.setView(ll,16,{animate:true});};',
  'window.confirmFloatingPin=function(){var center=map.getCenter();if(window.ReactNativeWebView){window.ReactNativeWebView.postMessage(JSON.stringify({type:"confirmCenter",coordinate:[center.lng,center.lat]}));}};',
  'window.centerTaxiMap=function(coordinate){if(coordinate&&coordinate.length===2){map.setView([coordinate[1],coordinate[0]],16,{animate:true});}};',
  'if(window.ReactNativeWebView){window.ReactNativeWebView.postMessage(JSON.stringify({type:"ready"}));}',
  '</script></body></html>'
].join('');

export default function OpenStreetMapMap({ selectionTarget, pickupCoordinate, destinationCoordinate, driverCoordinate, routeStartCoordinate, routeEndCoordinate, mapCenterCoordinate, onMapSelect, onRouteInfo, onRouteStatus, onCurrentLocation }) {
  const webViewRef = useRef(null);
  const pendingUserLocation = useRef(null);
  const webReadyRef = useRef(false);
  const [webReady, setWebReady] = useState(false);
  const [routeCoordinates, setRouteCoordinates] = useState([]);
  const [routeMessage, setRouteMessage] = useState('');
  const [locationMessage, setLocationMessage] = useState('');
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    let active = true;
    let timer = null;

    async function loadRoute() {
      const routeStart = routeStartCoordinate === undefined ? pickupCoordinate : routeStartCoordinate;
      const routeEnd = routeEndCoordinate === undefined ? destinationCoordinate : routeEndCoordinate;
      if (!routeStart || !routeEnd) {
        setRouteCoordinates([]);
        setRouteMessage('');
        if (onRouteInfo) onRouteInfo(null);
        if (onRouteStatus) onRouteStatus('');
        return;
      }

      setRouteMessage('جارٍ حساب المسار عبر الطريق...');
      if (onRouteStatus) onRouteStatus('جارٍ حساب مسافة الطريق...');
      if (onRouteInfo) onRouteInfo(null);

      try {
        const start = routeStart.join(',');
        const end = routeEnd.join(',');
        const url = 'https://router.project-osrm.org/route/v1/driving/' + start + ';' + end +
          '?overview=full&geometries=geojson';
        const controller = new AbortController();
        const requestTimeout = setTimeout(() => controller.abort(), 12000);
        let response;
        try {
          response = await fetch(url, { headers: { 'User-Agent': 'FriendsTaxiKarbala/1.0' }, signal: controller.signal });
        } finally {
          clearTimeout(requestTimeout);
        }
        if (!response.ok) throw new Error('OSRM request failed: ' + response.status);
        const data = await response.json();
        const route = data.routes && data.routes[0];
        if (!route || !route.geometry || !route.geometry.coordinates) throw new Error('No route returned');
        if (!active) return;

        setRouteCoordinates(route.geometry.coordinates);
        setRouteMessage('');
        if (onRouteStatus) onRouteStatus('');
        if (onRouteInfo) {
          onRouteInfo({
            distanceKm: (route.distance / 1000).toFixed(2),
            durationMinutes: Math.max(1, Math.round(route.duration / 60))
          });
        }
      } catch (error) {
        if (!active) return;
        setRouteCoordinates([]);
        setRouteMessage('تعذر حساب الطريق حالياً. افحص الإنترنت ثم أعد تحديد نقطة الوصول.');
        if (onRouteStatus) onRouteStatus('تعذر حساب المسافة. افحص الإنترنت وأعد تحديد نقطة الوصول.');
        if (onRouteInfo) onRouteInfo(null);
        console.log('OSRM route error:', error);
      }
    }

    if ((routeStartCoordinate === undefined ? pickupCoordinate : routeStartCoordinate) && (routeEndCoordinate === undefined ? destinationCoordinate : routeEndCoordinate)) {
      // Delay requests slightly so rapid map taps do not overload the public demo service.
      timer = setTimeout(loadRoute, 1100);
    } else {
      loadRoute();
    }

    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [pickupCoordinate, destinationCoordinate, routeStartCoordinate, routeEndCoordinate, onRouteInfo, onRouteStatus]);

  useEffect(() => {
    let cancelled = false;
    async function locateOnMapOpen() {
      try {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (!permission.granted || cancelled) return;
        const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        if (cancelled) return;
        const coordinate = [position.coords.longitude, position.coords.latitude];
        if (webReadyRef.current && webViewRef.current) {
          webViewRef.current.injectJavaScript('window.showUserLocation(' + JSON.stringify(coordinate) + '); true;');
        } else {
          pendingUserLocation.current = coordinate;
        }
      } catch (error) {
        console.log('Initial map location error:', error);
      }
    }
    locateOnMapOpen();
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    if (!webReady || !webViewRef.current) return;
    if (pendingUserLocation.current) {
      webViewRef.current.injectJavaScript('window.showUserLocation(' + JSON.stringify(pendingUserLocation.current) + '); true;');
      pendingUserLocation.current = null;
    }
  }, [webReady]);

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
      if (message.type === 'ready') {
        webReadyRef.current = true;
        setWebReady(true);
        if (pendingUserLocation.current && webViewRef.current) {
          webViewRef.current.injectJavaScript('window.showUserLocation(' + JSON.stringify(pendingUserLocation.current) + '); true;');
          pendingUserLocation.current = null;
        }
      }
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
      {!!locationMessage && <View style={styles.locationMessageBox}><Text style={styles.routeMessage}>{locationMessage}</Text></View>}
      {!!routeMessage && <View style={styles.routeMessageBox}><Text style={styles.routeMessage}>{routeMessage}</Text></View>}

      <View style={styles.attribution}><Text style={styles.attributionText}>الخرائط: OpenStreetMap | المسارات: OSRM</Text></View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, width: '100%', height: '100%', backgroundColor: '#e6eee8' },
  map: { flex: 1, backgroundColor: '#e6eee8' },
  controls: { position: 'absolute', bottom: 28, left: 10, right: 10 },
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