// swift-tools-version: 5.9

import PackageDescription

let package = Package(
  name: "kolomkit",
  platforms: [.iOS("13.0")],
  products: [.library(name: "kolomkit", targets: ["kolomkit"])],
  dependencies: [],
  targets: [.target(name: "kolomkit", dependencies: [])]
)
