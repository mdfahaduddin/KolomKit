Pod::Spec.new do |s|
  s.name             = 'kolomkit'
  s.version          = '0.2.0'
  s.summary          = 'Free rich text editor for Flutter.'
  s.homepage         = 'https://kolom-kit.vercel.app'
  s.license          = { :type => 'MIT', :file => '../LICENSE' }
  s.author           = 'KolomKit'
  s.source           = { :path => '.' }
  s.source_files     = 'kolomkit/Sources/kolomkit/**/*.swift'
  s.dependency 'Flutter'
  s.platform = :ios, '13.0'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES', 'EXCLUDED_ARCHS[sdk=iphonesimulator*]' => 'i386' }
  s.swift_version = '5.0'
end
