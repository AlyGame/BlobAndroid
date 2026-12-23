import Capacitor
import CoreLocation
import MapKit
import UIKit
import WebKit

final class PassThroughWebView: WKWebView {
    var passThroughEnabled = false
    var interactiveRects: [CGRect] = []
    weak var tabBarRef: UITabBar?
    weak var nativeMapRef: MKMapView?

    override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
        if let tabBar = tabBarRef, !tabBar.isHidden, tabBar.window != nil, tabBar.isUserInteractionEnabled {
            let pointInTabBar = tabBar.convert(point, from: self)
            if tabBar.bounds.contains(pointInTabBar) {
                return tabBar.hitTest(pointInTabBar, with: event) ?? tabBar
            }
        }
        if passThroughEnabled {
            let insideUI = interactiveRects.contains { rect in
                guard rect.width > 0, rect.height > 0,
                      rect.width < bounds.width * 0.96 || rect.height < bounds.height * 0.72 else {
                    return false
                }
                return rect.contains(point)
            }
            if !insideUI {
                guard let nativeMap = nativeMapRef,
                      !nativeMap.isHidden,
                      nativeMap.isUserInteractionEnabled else {
                    return nil
                }
                let pointInMap = nativeMap.convert(point, from: self)
                return nativeMap.hitTest(pointInMap, with: event) ?? nativeMap
            }
        }
        return super.hitTest(point, with: event)
    }
}

/// Keeps the Capacitor app shell, presents the native Apple Liquid Glass UITabBar,
/// and presents the system MapKit map on iOS when on the Map tab.
final class NativeMapBridgeViewController: CAPBridgeViewController, WKScriptMessageHandler, MKMapViewDelegate, UITabBarDelegate, CLLocationManagerDelegate {
    private var passThroughWebView: PassThroughWebView?
    private var nativeMap: MKMapView?
    private var nativeTabBar: UITabBar?
    private var nativeTabBarHeightConstraint: NSLayoutConstraint?
    private let locationManager = CLLocationManager()
    private var activeTab: String = "scan"
    private var reportAnnotations: [String: MKPointAnnotation] = [:]
    private var annotationIds: [ObjectIdentifier: String] = [:]
    private var reportScores: [String: Int] = [:]
    private var reportColors: [String: UIColor] = [:]
    private var hasCenteredOnUser = false
    private var hasFramedReports = false

    override func webView(with frame: CGRect, configuration: WKWebViewConfiguration) -> WKWebView {
        let wv = PassThroughWebView(frame: frame, configuration: configuration)
        self.passThroughWebView = wv
        return wv
    }

    private let tabIds = ["scan", "map", "rewards", "profile"]
    private static let defaultRegion = MKCoordinateRegion(
        center: CLLocationCoordinate2D(latitude: 44.4362, longitude: 26.0911),
        span: MKCoordinateSpan(latitudeDelta: 0.06, longitudeDelta: 0.06)
    )

    override var preferredStatusBarStyle: UIStatusBarStyle {
        return .lightContent
    }

    override var childForStatusBarStyle: UIViewController? {
        return nil
    }

    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(WasteDetectionPlugin())
        bridge?.registerPluginInstance(NativeCameraPlugin())
        bridge?.registerPluginInstance(NativeLocationPlugin())
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        overrideUserInterfaceStyle = .dark
        view.backgroundColor = .black
        setNeedsStatusBarAppearanceUpdate()

        locationManager.delegate = self
        locationManager.desiredAccuracy = kCLLocationAccuracyHundredMeters

        guard let webView = bridge?.webView else { return }

        // 1. Native Apple Maps (MKMapView) behind the transparent WebView
        let map = MKMapView(frame: view.bounds)
        map.translatesAutoresizingMaskIntoConstraints = false
        map.mapType = .standard
        map.overrideUserInterfaceStyle = .dark
        map.showsCompass = true
        map.showsScale = true
        map.showsUserLocation = true
        map.delegate = self
        map.pointOfInterestFilter = .includingAll
        map.isMultipleTouchEnabled = true
        map.layoutMargins = UIEdgeInsets(top: 8, left: 8, bottom: 32, right: 8)
        map.setRegion(Self.defaultRegion, animated: false)
        map.isHidden = true
        view.insertSubview(map, at: 0)
        NSLayoutConstraint.activate([
            map.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            map.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            map.topAnchor.constraint(equalTo: view.topAnchor),
            map.bottomAnchor.constraint(equalTo: view.bottomAnchor),
        ])
        nativeMap = map
        passThroughWebView?.nativeMapRef = map

        // 2. Native Apple Liquid Glass UITabBar (hidden until user completes onboarding)
        let tabBar = UITabBar(frame: .zero)
        tabBar.translatesAutoresizingMaskIntoConstraints = false
        tabBar.delegate = self
        tabBar.overrideUserInterfaceStyle = .dark
        tabBar.isHidden = true
        let items = [
            UITabBarItem(title: "Scan", image: UIImage(systemName: "camera.viewfinder"), tag: 0),
            UITabBarItem(title: "Map", image: UIImage(systemName: "map"), tag: 1),
            UITabBarItem(title: "Rewards", image: UIImage(systemName: "gift"), tag: 2),
            UITabBarItem(title: "Profile", image: UIImage(systemName: "person.crop.circle"), tag: 3),
        ]
        tabBar.items = items
        tabBar.selectedItem = items[0]
        view.addSubview(tabBar)
        let tabBarHeight = tabBar.heightAnchor.constraint(equalToConstant: 49)
        tabBarHeight.isActive = true
        nativeTabBarHeightConstraint = tabBarHeight
        NSLayoutConstraint.activate([
            tabBar.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            tabBar.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            tabBar.bottomAnchor.constraint(equalTo: view.bottomAnchor),
        ])
        nativeTabBar = tabBar
        passThroughWebView?.tabBarRef = tabBar
        view.bringSubviewToFront(tabBar)

        // 3. Configure WebView dark flat background & JS <-> Native bridges
        webView.isOpaque = false
        webView.backgroundColor = .black
        webView.scrollView.isOpaque = false
        webView.scrollView.backgroundColor = .black
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.overrideUserInterfaceStyle = .dark

        let controller = webView.configuration.userContentController
        controller.add(self, name: "blobMapReports")
        controller.add(self, name: "blobMapFocus")
        controller.add(self, name: "blobMapHitZones")
        controller.add(self, name: "blobTabSync")

        let legacyPoints = UserDefaults.standard.integer(forKey: "blob.userPoints")
        let bridgeScriptSource = """
        (function() {
          window.__blobLegacyUserPoints = Math.max(window.__blobLegacyUserPoints || 0, \(legacyPoints));
          function applyClasses() {
            if (document.documentElement) {
              document.documentElement.classList.add('blob-native-mapkit', 'blob-native-ios-tabs');
            }
          }
          if (document.documentElement) {
            applyClasses();
          } else {
            document.addEventListener('DOMContentLoaded', applyClasses, { once: true });
          }
          if (!window.__blobNativeBridgeInstalled) {
            window.__blobNativeBridgeInstalled = true;
            window.addEventListener('blob-map-reports', function(e) {
              if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.blobMapReports) {
                window.webkit.messageHandlers.blobMapReports.postMessage(e.detail);
              }
            });
            window.addEventListener('blob-map-focus', function(e) {
              if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.blobMapFocus) {
                window.webkit.messageHandlers.blobMapFocus.postMessage(e.detail);
              }
            });
            window.addEventListener('blob-tab-sync', function(e) {
              if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.blobTabSync) {
                window.webkit.messageHandlers.blobTabSync.postMessage(e.detail);
              }
            });
          }
        })();
        """
        let userScript = WKUserScript(source: bridgeScriptSource, injectionTime: .atDocumentStart, forMainFrameOnly: true)
        controller.addUserScript(userScript)
        webView.evaluateJavaScript(bridgeScriptSource, completionHandler: nil)
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        if let map = nativeMap {
            let bottomInset = 32 + view.safeAreaInsets.bottom
            map.layoutMargins = UIEdgeInsets(
                top: 8 + view.safeAreaInsets.top,
                left: 8,
                bottom: bottomInset,
                right: 8
            )
            raiseNativeMapLegalControls(in: map, bottomInset: bottomInset)
        }
        if let tabBarHeight = nativeTabBarHeightConstraint {
            tabBarHeight.constant = 49 + view.safeAreaInsets.bottom
        }
        if let map = nativeMap {
            view.sendSubviewToBack(map)
        }
        if let tabBar = nativeTabBar {
            tabBar.isUserInteractionEnabled = true
            passThroughWebView?.tabBarRef = tabBar
            if !tabBar.isHidden {
                view.bringSubviewToFront(tabBar)
            }
        }
    }

    private func raiseNativeMapLegalControls(in map: MKMapView, bottomInset: CGFloat) {
        func visit(_ view: UIView) {
            let className = String(describing: type(of: view))
            let looksLikeLegalControl =
                className.lowercased().contains("attribution") ||
                className.lowercased().contains("applelogo") ||
                className.lowercased().contains("legal")

            if looksLikeLegalControl,
               view.frame.width > 0,
               view.frame.height > 0,
               view.frame.minX < map.bounds.width * 0.35,
               view.frame.maxY > map.bounds.height - 70 {
                var frame = view.frame
                frame.origin.y = map.bounds.height - bottomInset - frame.height
                view.frame = frame
            }

            for child in view.subviews {
                visit(child)
            }
        }

        visit(map)
    }

    // MARK: - CLLocationManagerDelegate

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        let status = manager.authorizationStatus
        if status == .authorizedWhenInUse || status == .authorizedAlways {
            nativeMap?.showsUserLocation = true
            manager.requestLocation()
        } else if status == .denied || status == .restricted {
            nativeMap?.showsUserLocation = false
            if !hasFramedReports {
                nativeMap?.setRegion(Self.defaultRegion, animated: false)
            }
        }
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let location = locations.last, !hasCenteredOnUser, let map = nativeMap else { return }
        hasCenteredOnUser = true
        let region = MKCoordinateRegion(
            center: location.coordinate,
            span: MKCoordinateSpan(latitudeDelta: 0.015, longitudeDelta: 0.015)
        )
        map.setRegion(region, animated: activeTab == "map")
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        // Keep the valid default region / report bounds if location lookup fails.
    }

    private func ensureLocationPermissionAndUpdate() {
        let status = locationManager.authorizationStatus
        switch status {
        case .notDetermined:
            locationManager.requestWhenInUseAuthorization()
        case .authorizedWhenInUse, .authorizedAlways:
            nativeMap?.showsUserLocation = true
            if let userCoord = nativeMap?.userLocation.location?.coordinate, CLLocationCoordinate2DIsValid(userCoord) {
                let region = MKCoordinateRegion(
                    center: userCoord,
                    span: MKCoordinateSpan(latitudeDelta: 0.015, longitudeDelta: 0.015)
                )
                nativeMap?.setRegion(region, animated: true)
            } else {
                locationManager.requestLocation()
            }
        default:
            nativeMap?.showsUserLocation = false
            if let map = nativeMap, map.region.span.latitudeDelta > 20 || !CLLocationCoordinate2DIsValid(map.region.center) {
                map.setRegion(Self.defaultRegion, animated: true)
            }
        }
    }

    // MARK: - UITabBarDelegate

    func tabBar(_ tabBar: UITabBar, didSelect item: UITabBarItem) {
        let index = item.tag
        guard index >= 0 && index < tabIds.count else { return }
        let selected = tabIds[index]
        setActiveTab(selected)
        bridge?.webView?.evaluateJavaScript(
            "window.dispatchEvent(new CustomEvent('blob-native-tab-select', { detail: '\(selected)' }));",
            completionHandler: nil
        )
    }

    private func setActiveTab(_ tab: String) {
        let wasMap = (activeTab == "map")
        activeTab = tab
        let isMap = (tab == "map")
        nativeMap?.isHidden = !isMap
        nativeMap?.isUserInteractionEnabled = isMap
        nativeMap?.isScrollEnabled = true
        nativeMap?.isZoomEnabled = true
        nativeMap?.isRotateEnabled = true
        nativeMap?.isPitchEnabled = true
        passThroughWebView?.passThroughEnabled = isMap
        if !isMap {
            passThroughWebView?.interactiveRects = []
        }
        bridge?.webView?.isOpaque = false
        bridge?.webView?.backgroundColor = isMap ? .clear : .black
        bridge?.webView?.scrollView.isOpaque = false
        bridge?.webView?.scrollView.backgroundColor = isMap ? .clear : .black
        if isMap && !wasMap {
            hasCenteredOnUser = false
            switch locationManager.authorizationStatus {
            case .notDetermined:
                locationManager.requestWhenInUseAuthorization()
            case .authorizedWhenInUse, .authorizedAlways:
                nativeMap?.showsUserLocation = true
                if let loc = nativeMap?.userLocation.location ?? locationManager.location,
                   CLLocationCoordinate2DIsValid(loc.coordinate) {
                    hasCenteredOnUser = true
                    nativeMap?.setRegion(
                        MKCoordinateRegion(
                            center: loc.coordinate,
                            span: MKCoordinateSpan(latitudeDelta: 0.02, longitudeDelta: 0.02)
                        ),
                        animated: false
                    )
                } else {
                    locationManager.requestLocation()
                }
            default:
                nativeMap?.setRegion(Self.defaultRegion, animated: false)
            }
            nativeMap?.setNeedsLayout()
        }
        if let tabBar = nativeTabBar {
            if let items = tabBar.items, let idx = tabIds.firstIndex(of: tab) {
                tabBar.selectedItem = items[idx]
            }
            view.bringSubviewToFront(tabBar)
        }
    }

    // MARK: - WKScriptMessageHandler

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        switch message.name {
        case "blobTabSync":
            guard let payload = message.body as? [String: Any] else { return }
            DispatchQueue.main.async { [weak self] in
                guard let self = self else { return }
                if let tab = payload["tab"] as? String {
                    self.setActiveTab(tab)
                }
                if let visible = payload["visible"] as? Bool, let tabBar = self.nativeTabBar {
                    tabBar.isHidden = !visible
                    if visible {
                        self.view.bringSubviewToFront(tabBar)
                    }
                }
                if let labels = payload["labels"] as? [String], labels.count == 4, let items = self.nativeTabBar?.items {
                    for (i, title) in labels.enumerated() {
                        items[i].title = title
                    }
                }
            }

        case "blobMapHitZones":
            DispatchQueue.main.async { [weak self] in
                guard let self = self, let rawRects = message.body as? [[String: Any]] else { return }
                let rects: [CGRect] = rawRects.compactMap { dict in
                    guard let x = (dict["x"] as? NSNumber)?.doubleValue,
                          let y = (dict["y"] as? NSNumber)?.doubleValue,
                          let w = (dict["w"] as? NSNumber)?.doubleValue,
                          let h = (dict["h"] as? NSNumber)?.doubleValue else { return nil }
                    return CGRect(x: x, y: y, width: w, height: h)
                }
                self.passThroughWebView?.interactiveRects = rects
            }

        case "blobMapFocus":
            DispatchQueue.main.async { [weak self] in
                guard let self = self, let map = self.nativeMap, let payload = message.body as? [String: Any] else { return }
                if let user = payload["user"] as? Bool, user {
                    self.ensureLocationPermissionAndUpdate()
                } else if let lat = (payload["lat"] as? NSNumber)?.doubleValue,
                          let lng = (payload["lng"] as? NSNumber)?.doubleValue {
                    let coord = CLLocationCoordinate2D(latitude: lat, longitude: lng)
                    guard CLLocationCoordinate2DIsValid(coord) else { return }
                    let region = MKCoordinateRegion(
                        center: coord,
                        span: MKCoordinateSpan(latitudeDelta: 0.01, longitudeDelta: 0.01)
                    )
                    map.setRegion(region, animated: true)
                }
            }

        case "blobMapReports":
            guard let reports = message.body as? [[String: Any]] else { return }
            DispatchQueue.main.async { [weak self] in
                self?.updateReportPins(reports)
            }

        default:
            break
        }
    }

    // MARK: - MKMapViewDelegate & Pins

    func mapView(_ mapView: MKMapView, viewFor annotation: MKAnnotation) -> MKAnnotationView? {
        guard !(annotation is MKUserLocation) else { return nil }
        let identifier = "blob-report-pin"
        let pinView = mapView.dequeueReusableAnnotationView(withIdentifier: identifier) as? MKMarkerAnnotationView
            ?? MKMarkerAnnotationView(annotation: annotation, reuseIdentifier: identifier)
        pinView.annotation = annotation
        pinView.clusteringIdentifier = annotation is MKClusterAnnotation ? nil : "blob-reports"
        if let cluster = annotation as? MKClusterAnnotation {
            let scores = cluster.memberAnnotations.compactMap { member -> Int? in
                guard let id = annotationIds[ObjectIdentifier(member as AnyObject)] else { return nil }
                return reportScores[id]
            }
            let average = scores.isEmpty ? 0 : Double(scores.reduce(0, +)) / Double(scores.count)
            let eco = max(1, min(10, 10.5 - average * 0.65))
            pinView.glyphText = String(Int((eco * 10).rounded()))
            pinView.markerTintColor = eco >= 7.5 ? .systemGreen : eco >= 6 ? .systemOrange : .systemRed
            pinView.canShowCallout = false
            return pinView
        }
        if let point = annotation as? MKPointAnnotation,
           let id = annotationIds[ObjectIdentifier(point)],
           let color = reportColors[id] {
            pinView.markerTintColor = color
        } else {
            pinView.markerTintColor = .systemGreen
        }
        pinView.glyphText = (annotation.title ?? nil)?.components(separatedBy: "/").first
        pinView.canShowCallout = true
        return pinView
    }

    func mapView(_ mapView: MKMapView, didSelect view: MKAnnotationView) {
        if let cluster = view.annotation as? MKClusterAnnotation {
            mapView.showAnnotations(cluster.memberAnnotations, animated: true)
            return
        }
        guard let annotation = view.annotation as? MKPointAnnotation else { return }
        if let reportId = annotationIds[ObjectIdentifier(annotation)],
           let encodedData = try? JSONEncoder().encode(reportId),
           let encodedId = String(data: encodedData, encoding: .utf8) {
            bridge?.webView?.evaluateJavaScript(
                "window.dispatchEvent(new CustomEvent('blob-map-select-report', { detail: \(encodedId) }));",
                completionHandler: nil
            )
        }
    }

    private func updateReportPins(_ reports: [[String: Any]]) {
        guard let map = nativeMap else { return }
        map.removeAnnotations(map.annotations.filter { !($0 is MKUserLocation) })
        reportAnnotations.removeAll()
        annotationIds.removeAll()
        reportColors.removeAll()
        reportScores.removeAll()

        var pins: [MKPointAnnotation] = []
        for report in reports {
            guard let id = report["id"] as? String,
                  let lat = (report["lat"] as? NSNumber)?.doubleValue,
                  let lng = (report["lng"] as? NSNumber)?.doubleValue,
                  let score = (report["score"] as? NSNumber)?.intValue else { continue }
            let coord = CLLocationCoordinate2D(latitude: lat, longitude: lng)
            guard CLLocationCoordinate2DIsValid(coord) else { continue }

            let status = report["status"] as? String
            let pin = MKPointAnnotation()
            pin.coordinate = coord
            let eco = max(1.0, min(10.0, 10.5 - Double(score) * 0.65))
            pin.title = "\(Int((eco * 10).rounded()))/100"
            pin.subtitle = (report["title"] as? String) ?? status
            reportScores[id] = score
            reportAnnotations[id] = pin
            annotationIds[ObjectIdentifier(pin)] = id
            reportColors[id] = (status == "cleaned" || eco >= 7.5) ? .systemGreen : eco >= 6 ? .systemOrange : .systemRed
            pins.append(pin)
        }
        map.addAnnotations(pins)
    }
}

/// Native iOS location plugin so permission dialogs always show "Blob" instead of "localhost".
@objc(NativeLocationPlugin)
public final class NativeLocationPlugin: CAPPlugin, CAPBridgedPlugin, CLLocationManagerDelegate {
    public let identifier = "NativeLocationPlugin"
    public let jsName = "NativeLocation"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getCurrentPosition", returnType: CAPPluginReturnPromise),
    ]

    private let locationManager = CLLocationManager()
    private var pendingCall: CAPPluginCall?
    private var timeoutWorkItem: DispatchWorkItem?

    public override func load() {
        super.load()
        DispatchQueue.main.async {
            self.locationManager.delegate = self
            self.locationManager.desiredAccuracy = kCLLocationAccuracyHundredMeters
        }
    }

    @objc func getCurrentPosition(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }

            let timeoutMs = max(1500, min(10000, call.getInt("timeoutMs") ?? 4500))
            let status: CLAuthorizationStatus
            if #available(iOS 14.0, *) {
                status = self.locationManager.authorizationStatus
            } else {
                status = CLLocationManager.authorizationStatus()
            }

            if status == .denied || status == .restricted {
                call.reject("Location permission denied")
                return
            }

            if let cached = self.locationManager.location,
               abs(cached.timestamp.timeIntervalSinceNow) <= 120,
               (status == .authorizedWhenInUse || status == .authorizedAlways) {
                call.resolve([
                    "latitude": cached.coordinate.latitude,
                    "longitude": cached.coordinate.longitude,
                    "accuracy": cached.horizontalAccuracy,
                ])
                return
            }

            self.finishPending(withError: "Replaced by newer location request")
            self.pendingCall = call

            let work = DispatchWorkItem { [weak self] in
                guard let self = self else { return }
                if let fallback = self.locationManager.location {
                    self.finishPending(withLocation: fallback)
                } else {
                    self.finishPending(withError: "Location request timed out")
                }
            }
            self.timeoutWorkItem = work
            DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(timeoutMs), execute: work)

            if status == .notDetermined {
                self.locationManager.requestWhenInUseAuthorization()
            } else {
                self.locationManager.requestLocation()
            }
        }
    }

    public func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        guard pendingCall != nil else { return }
        let status: CLAuthorizationStatus
        if #available(iOS 14.0, *) {
            status = manager.authorizationStatus
        } else {
            status = CLLocationManager.authorizationStatus()
        }
        switch status {
        case .authorizedWhenInUse, .authorizedAlways:
            manager.requestLocation()
        case .denied, .restricted:
            finishPending(withError: "Location permission denied")
        default:
            break
        }
    }

    public func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let latest = locations.last else { return }
        finishPending(withLocation: latest)
    }

    public func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        if let fallback = manager.location {
            finishPending(withLocation: fallback)
        } else {
            finishPending(withError: error.localizedDescription)
        }
    }

    private func finishPending(withLocation location: CLLocation) {
        timeoutWorkItem?.cancel()
        timeoutWorkItem = nil
        guard let call = pendingCall else { return }
        pendingCall = nil
        call.resolve([
            "latitude": location.coordinate.latitude,
            "longitude": location.coordinate.longitude,
            "accuracy": location.horizontalAccuracy,
        ])
    }

    private func finishPending(withError message: String) {
        timeoutWorkItem?.cancel()
        timeoutWorkItem = nil
        guard let call = pendingCall else { return }
        pendingCall = nil
        call.reject(message)
    }
}
