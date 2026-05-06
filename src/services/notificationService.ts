export class NotificationService {
  private static audio: HTMLAudioElement | null = null;
  private static soundUrl = "https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3"; // High-quality digital bell

  static init() {
    if (!this.audio) {
      this.audio = new Audio(this.soundUrl);
      this.audio.load();
    }
  }

  static async playAlert() {
    try {
      if (!this.audio) this.init();
      if (this.audio) {
        this.audio.currentTime = 0;
        await this.audio.play();
      }
    } catch (error) {
      console.warn("Audio playback failed. User interaction might be required.", error);
    }
  }

  static stopAlert() {
    if (this.audio) {
      this.audio.pause();
      this.audio.currentTime = 0;
    }
  }

  static async requestPermission(): Promise<boolean> {
    if (!("Notification" in window)) {
      return false;
    }
    
    if (Notification.permission === "granted") {
      return true;
    }

    const permission = await Notification.requestPermission();
    return permission === "granted";
  }

  static showBrowserNotification(title: string, body: string) {
    if (Notification.permission === "granted") {
      new Notification(title, {
        body,
        icon: "/vite.svg"
      });
    }
  }

  static notify(title: string, body: string) {
    this.showBrowserNotification(title, body);
    this.playAlert();
  }
}
