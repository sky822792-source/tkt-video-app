import React, { useState, useEffect, useRef } from 'react';
import { 
  StyleSheet, 
  View, 
  Text, 
  Alert,
  ActivityIndicator,
  TouchableOpacity,
  SafeAreaView,
  Image,
  Platform
} from 'react-native';
import { Video } from 'expo-av';
import { doc, getDoc } from 'firebase/firestore';
import { db, USE_FAKE_MODE, localStore } from '../config/firebase';
import { getCurrentUser } from '../services/authService';
import { checkPointsForVideo, deductPoints } from '../services/pointsService';
import { MaterialIcons } from '@expo/vector-icons';

const VideoPlayerScreen = ({ route, navigation }) => {
  const { videoId } = route.params;
  const [video, setVideo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [user, setUser] = useState(null);
  const [pointsDeducted, setPointsDeducted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [durationMillis, setDurationMillis] = useState(0);
  const [positionMillis, setPositionMillis] = useState(0);
  const [progressWidth, setProgressWidth] = useState(0);
  const [previewImages, setPreviewImages] = useState([]); // [{time, url}]
  const videoRef = useRef(null);

  useEffect(() => {
    loadUserAndVideo();
  }, []);

  const loadUserAndVideo = async () => {
    try {
      // 获取当前用户
      const userResult = await getCurrentUser();
      if (!userResult.success) {
        setError('无法获取用户信息，请重新登录');
        return;
      }
      setUser(userResult.user);

      // 获取视频信息（支持本地模式）
      let selectedVideo = null;
      if (USE_FAKE_MODE) {
        const v = localStore.videos.find(v => v.id === videoId);
        if (!v) {
          setError('视频不存在或已被删除');
          return;
        }
        selectedVideo = v;
        setVideo(v);
      } else {
        const videoDoc = await getDoc(doc(db, 'videos', videoId));
        if (!videoDoc.exists()) {
          setError('视频不存在或已被删除');
          return;
        }
        const videoData = {
          id: videoDoc.id,
          ...videoDoc.data()
        };
        selectedVideo = videoData;
        setVideo(videoData);
      }

      // 检查用户积分是否足够
      const pointsCheck = await checkPointsForVideo(userResult.user.uid, videoId);
      if (!pointsCheck.success) {
        setError(pointsCheck.error);
        return;
      }
      if (pointsCheck.alreadyWatched) {
        setPointsDeducted(true);
      }

      // 生成预览图（web）
      if (Platform.OS === 'web') {
        try {
          const src = (selectedVideo?.videoUrl || selectedVideo?.sourceUrl || null);
          if (src) {
            const thumbs = await generateRandomPreviews(src, 6);
            setPreviewImages(thumbs);
          }
        } catch (e) {
          // 忽略失败
        }
      }
    } catch (error) {
      console.error('加载视频错误:', error);
      setError('加载视频时发生错误');
    } finally {
      setLoading(false);
    }
  };

  const handlePlaybackStatusUpdate = async (status) => {
    // 当视频开始播放且积分尚未扣除时，扣除积分
    if (status.isPlaying && !pointsDeducted && user) {
      try {
        // 再次检查积分是否足够
        const pointsCheck = await checkPointsForVideo(user.uid, videoId);
        if (!pointsCheck.success) {
          videoRef.current.pauseAsync();
          setError(pointsCheck.error);
          return;
        }

        // 扣除积分
        const deductResult = await deductPoints(user.uid, video.pointsCost || 0, videoId);
        if (deductResult.success) {
          setPointsDeducted(true);
        } else {
          videoRef.current.pauseAsync();
          setError('扣除积分失败: ' + deductResult.error);
        }
      } catch (error) {
        console.error('扣除积分错误:', error);
        videoRef.current.pauseAsync();
        setError('扣除积分时发生错误');
      }
    }
    if (status.durationMillis != null) setDurationMillis(status.durationMillis);
    if (status.positionMillis != null) setPositionMillis(status.positionMillis);
  };

  const handleSeekToFraction = async (fraction) => {
    if (!videoRef.current || !durationMillis) return;
    const next = Math.max(0, Math.min(durationMillis * fraction, durationMillis));
    try {
      await videoRef.current.setPositionAsync(next);
    } catch (e) {
      console.warn('seek error', e);
    }
  };

  const handleProgressResponder = (evt) => {
    if (!progressWidth) return;
    const x = evt.nativeEvent.locationX;
    const fraction = Math.max(0, Math.min(x / progressWidth, 1));
    handleSeekToFraction(fraction);
  };

  const toggleFullscreen = () => {
    setIsFullscreen(v => !v);
  };

  const generateRandomPreviews = (src, count) => {
    return new Promise((resolve, reject) => {
      try {
        const videoEl = document.createElement('video');
        videoEl.crossOrigin = 'anonymous';
        videoEl.src = src;
        videoEl.preload = 'auto';
        videoEl.muted = true;
        const onLoaded = async () => {
          const duration = videoEl.duration || 0;
          const times = Array.from({ length: count }, () => {
            const r = Math.random();
            return duration ? duration * (0.1 + 0.8 * r) : 0;
          });
          const results = [];
          for (const t of times) {
            try {
              await new Promise((res) => {
                const onSeeked = () => res();
                videoEl.currentTime = t;
                videoEl.addEventListener('seeked', onSeeked, { once: true });
              });
              const canvas = document.createElement('canvas');
              canvas.width = Math.min(320, videoEl.videoWidth || 320);
              canvas.height = Math.min(180, videoEl.videoHeight || 180);
              const ctx = canvas.getContext('2d');
              ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
              const dataUrl = canvas.toDataURL('image/jpeg');
              results.push({ time: t, url: dataUrl });
            } catch {}
          }
          cleanup();
          resolve(results);
        };
        const onError = (e) => { cleanup(); reject(e); };
        const cleanup = () => {
          videoEl.removeEventListener('loadedmetadata', onLoaded);
          videoEl.removeEventListener('error', onError);
        };
        videoEl.addEventListener('loadedmetadata', onLoaded, { once: true });
        videoEl.addEventListener('error', onError, { once: true });
        videoEl.load();
      } catch (e) {
        reject(e);
      }
    });
  };

  const handleGoBack = () => {
    navigation.goBack();
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#4a90e2" />
        <Text style={styles.loadingText}>加载中...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <SafeAreaView style={styles.errorContainer}>
        <MaterialIcons name="error-outline" size={60} color="#e74c3c" />
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity 
          style={styles.backButton}
          onPress={handleGoBack}
        >
          <Text style={styles.backButtonText}>返回视频列表</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={[styles.videoContainer, isFullscreen && styles.videoContainerFullscreen]}>
        <Video
          ref={videoRef}
          source={{ uri: (video?.sourceUrl || video?.videoUrl) }}
          rate={1.0}
          volume={1.0}
          isMuted={false}
          resizeMode="contain"
          shouldPlay={false}
          isLooping={false}
          style={styles.video}
          useNativeControls
          onPlaybackStatusUpdate={handlePlaybackStatusUpdate}
          onError={() => setError('视频播放失败，请返回列表或尝试其他视频')}
        />
        <View style={styles.controlsOverlay}>
          <TouchableOpacity style={styles.controlButton} onPress={toggleFullscreen}>
            <MaterialIcons name={isFullscreen ? 'fullscreen-exit' : 'fullscreen'} size={24} color="#fff" />
          </TouchableOpacity>
        </View>
        <View 
          style={styles.progressBar}
          onLayout={(e) => setProgressWidth(e.nativeEvent.layout.width)}
          onStartShouldSetResponder={() => true}
          onResponderMove={handleProgressResponder}
          onResponderRelease={handleProgressResponder}
        >
          <View style={[styles.progressFill, { width: durationMillis ? `${(positionMillis / durationMillis) * 100}%` : '0%' }]} />
        </View>
      </View>
      
      <View style={styles.infoContainer}>
        <Text style={styles.videoTitle}>{video.title}</Text>
        
        <View style={styles.pointsInfo}>
          <MaterialIcons name="stars" size={20} color="#ffc107" />
          <Text style={styles.pointsCost}>
            {pointsDeducted 
              ? `已扣除 ${video.pointsCost || 0} 积分` 
              : `观看需要 ${video.pointsCost || 0} 积分`}
          </Text>
        </View>
        
        <Text style={styles.videoDescription}>{video.description}</Text>

        {Platform.OS === 'web' && previewImages.length > 0 ? (
          <View style={styles.previewGrid}>
            {previewImages.map((p, idx) => (
              <Image key={idx} source={{ uri: p.url }} style={styles.previewImage} />
            ))}
          </View>
        ) : null}
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    color: '#666',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  errorText: {
    marginTop: 10,
    fontSize: 16,
    color: '#e74c3c',
    textAlign: 'center',
    marginBottom: 20,
  },
  backButton: {
    backgroundColor: '#4a90e2',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 5,
  },
  backButtonText: {
    color: '#fff',
    fontSize: 16,
  },
  videoContainer: {
    width: '100%',
    aspectRatio: 16 / 9,
    backgroundColor: '#000',
  },
  videoContainerFullscreen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 999,
  },
  video: {
    width: '100%',
    height: '100%',
  },
  controlsOverlay: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: 'rgba(0,0,0,0.4)',
    borderRadius: 20,
    padding: 6,
  },
  controlButton: {
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  progressBar: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    right: 10,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.3)',
  },
  progressFill: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#4a90e2',
  },
  infoContainer: {
    padding: 15,
  },
  videoTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 10,
  },
  pointsInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 15,
    backgroundColor: '#f8f9fa',
    padding: 10,
    borderRadius: 5,
  },
  pointsCost: {
    marginLeft: 5,
    fontSize: 14,
    color: '#666',
  },
  videoDescription: {
    fontSize: 14,
    color: '#666',
    lineHeight: 20,
  },
  previewGrid: {
    marginTop: 10,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  previewImage: {
    width: '32%',
    aspectRatio: 16 / 9,
    borderRadius: 6,
    marginBottom: 8,
  },
});

export default VideoPlayerScreen;