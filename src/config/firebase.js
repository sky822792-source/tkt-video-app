import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

// Firebase配置
const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "your-app.firebaseapp.com",
  projectId: "your-app-id",
  storageBucket: "your-app.appspot.com",
  messagingSenderId: "your-sender-id",
  appId: "your-app-id"
};

// 初始化Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);

// 本地假数据模式开关（生产使用云端 Firestore 请设为 false）
export const USE_FAKE_MODE = false;

// 简单的内存存储，用于本地模式
export const localStore = {
  currentUser: null,
  users: {}, // { uid: { uid, username, role, points, isActive, email } }
  watched: {}, // { uid: Set(videoId) }
  videos: [
    {
      id: 'vid1',
      title: '示例视频一：Big Buck Bunny',
      description: '用于测试的公开示例视频',
      pointsCost: 10,
      thumbnailUrl: 'https://via.placeholder.com/300x200',
      sourceUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
      createdAt: new Date().toISOString(),
      isHot: true
    },
    {
      id: 'vid2',
      title: '示例视频二：Sintel Trailer',
      description: '另一个测试示例视频',
      pointsCost: 5,
      thumbnailUrl: 'https://via.placeholder.com/300x200',
      sourceUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4',
      createdAt: new Date().toISOString(),
      isHot: false
    }
  ]
};

export { auth, db, storage };