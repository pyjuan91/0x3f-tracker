cask "0x3f-tracker" do
  version "__VERSION__"
  sha256 "__SHA256__"

  url "https://github.com/pyjuan91/0x3f-tracker/releases/download/v#{version}/0x3f-tracker_#{version}_universal.dmg"
  name "0x3f LeetCode Tracker"
  desc "Track progress through 0x3f's LeetCode problem sets"
  homepage "https://github.com/pyjuan91/0x3f-tracker"

  depends_on macos: :ventura

  app "0x3f LeetCode Tracker.app"

  zap trash: [
    "~/Library/Application Support/com.ox3f.tracker",
    "~/Library/Caches/com.ox3f.tracker",
    "~/Library/Preferences/com.ox3f.tracker.plist",
    "~/Library/WebKit/com.ox3f.tracker",
  ]

  caveats <<~EOS
    This app is not notarized by Apple, so macOS blocks it at first.
    If you trust it, allow it with:
      xattr -dr com.apple.quarantine "#{appdir}/0x3f LeetCode Tracker.app"
    or use System Settings > Privacy & Security > Open Anyway.
  EOS
end
