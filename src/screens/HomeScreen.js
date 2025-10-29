import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, 
  View, 
  Text, 
  FlatList, 
  TouchableOpacity, 
  Alert,
  ActivityIndicator,
  Image,
  Platform
} from 'react-native';
import { collection, getDocs, query, orderBy } from 'firebase/firestore';
import { db, USE_FAKE_MODE, localStore } from '../config/firebase';
import { getCurrentUser, logoutUser } from '../services/authService';
import { getUserPoints } from '../services/pointsService';
import { MaterialIcons } from '@expo/vector-icons';

const HomeScreen = ({ navigation }) => {
  const [videos, setVideos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [userPoints, setUserPoints] = useState(0);
  const [userData, setUserData] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;
  const [thumbnails, setThumbnails] = useState({}); // { videoId: dataURL }
  const [activeCategory, setActiveCategory] = useState('all'); // 'all' | 'hot'

  useEffect(() => {
    loadUserData();
    loadVideos();
    
    // 添加导航监听器，每次进入页面时刷新数据
    const unsubscribe = navigation.addListener('focus', () => {
      loadUserData();
    });

    return unsubscribe;
  }, [navigation]);

  const loadUserData = async () => {
    try {
      const userResult = await getCurrentUser();
      if (userResult.success) {
        setUserData(userResult.user);
        
        // 获取用户积分
        const pointsResult = await getUserPoints(userResult.user.uid);
        if (pointsResult.success) {
          setUserPoints(pointsResult.points);
        }
      } else {
        // 如果获取用户信息失败，返回登录页
        Alert.alert('会话过期', '请重新登录');
        navigation.replace('Login');
      }
    } catch (error) {
      console.error('加载用户数据错误:', error);
    }
  };

  const loadVideos = async () => {
    try {
      if (USE_FAKE_MODE) {
        setVideos(localStore.videos);
        return;
      }
      const videosQuery = query(collection(db, 'videos'), orderBy('createdAt', 'desc'));
      const querySnapshot = await getDocs(videosQuery);
      
      const videosList = [];
      querySnapshot.forEach((doc) => {
        videosList.push({
          id: doc.id,
          ...doc.data()
        });
      });
      
      setVideos(videosList);
    } catch (error) {
      console.error('加载视频错误:', error);
      if (!USE_FAKE_MODE) {
        Alert.alert('错误', '无法加载视频列表');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // 在 web 环境生成随机帧缩略图
    const run = async () => {
      if (Platform.OS !== 'web') return;
      const entries = videos.map(v => ({ id: v.id, src: v.sourceUrl || v.videoUrl }));
      const nextThumbs = {};
      for (const { id, src } of entries) {
        if (!src) continue;
        try {
          const url = await generateRandomFrameThumbnail(src);
          nextThumbs[id] = url;
        } catch (e) {
          // 忽略失败，使用默认缩略图
        }
      }
      setThumbnails(prev => ({ ...prev, ...nextThumbs }));
    };
    run();
  }, [videos]);

  const generateRandomFrameThumbnail = (src) => {
    return new Promise((resolve, reject) => {
      try {
        const videoEl = document.createElement('video');
        videoEl.crossOrigin = 'anonymous';
        videoEl.src = src;
        videoEl.preload = 'auto';
        videoEl.muted = true;
        const onLoaded = () => {
          const duration = videoEl.duration || 0;
          const rand = Math.max(0.0, Math.min(1.0, Math.random()));
          const time = duration ? (duration * (0.1 + 0.8 * rand)) : 0;
          const onSeeked = () => {
            try {
              const canvas = document.createElement('canvas');
              canvas.width = Math.min(320, videoEl.videoWidth || 320);
              canvas.height = Math.min(180, videoEl.videoHeight || 180);
              const ctx = canvas.getContext('2d');
              ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
              const dataUrl = canvas.toDataURL('image/jpeg');
              resolve(dataUrl);
            } catch (err) {
              reject(err);
            } finally {
              cleanup();
            }
          };
          videoEl.currentTime = time;
          videoEl.addEventListener('seeked', onSeeked, { once: true });
        };
        const onError = (e) => {
          cleanup();
          reject(e);
        };
        const cleanup = () => {
          videoEl.removeEventListener('loadedmetadata', onLoaded);
        };
        videoEl.addEventListener('loadedmetadata', onLoaded, { once: true });
        videoEl.addEventListener('error', onError, { once: true });
        // 触发加载
        videoEl.load();
      } catch (e) {
        reject(e);
      }
    });
  };

  const handleLogout = async () => {
    try {
      await logoutUser();
      navigation.replace('Login');
    } catch (error) {
      Alert.alert('错误', '登出失败');
    }
  };

  const handleVideoPress = (video) => {
    navigation.navigate('VideoPlayer', { videoId: video.id });
  };

  const filteredVideos = activeCategory === 'hot' ? videos.filter(v => !!v.isHot) : videos;
  const totalPages = Math.max(1, Math.ceil(filteredVideos.length / pageSize));
  const pagedVideos = filteredVideos.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const goPrev = () => setCurrentPage(p => Math.max(1, p - 1));
  const goNext = () => setCurrentPage(p => Math.min(totalPages, p + 1));

  const renderVideoItem = ({ item }) => (
    <TouchableOpacity 
      style={styles.videoCard}
      onPress={() => handleVideoPress(item)}
    >
      <View style={styles.thumbnailContainer}>
        <Image 
          source={{ uri: thumbnails[item.id] || item.thumbnailUrl || 'https://via.placeholder.com/300x200' }} 
          style={styles.thumbnail}
        />
        {userData && localStore.watched[userData.uid] && localStore.watched[userData.uid].has(item.id) ? (
          <View style={styles.watchedBadge}><Text style={styles.watchedBadgeText}>已观看</Text></View>
        ) : null}
        {item.isHot ? (
          <View style={styles.hotBadge}>
            <MaterialIcons name="whatshot" size={14} color="#fff" />
            <Text style={styles.hotBadgeText}>HOT</Text>
          </View>
        ) : null}
        <View style={styles.pointsBadge}>
          <Text style={styles.pointsText}>{item.pointsCost || 0} 积分</Text>
        </View>
      </View>
      <View style={styles.videoInfo}>
        <Text style={styles.videoTitle} numberOfLines={2}>{item.title}</Text>
        <Text style={styles.videoDescription} numberOfLines={2}>{item.description}</Text>
      </View>
    </TouchableOpacity>
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#4a90e2" />
        <Text style={styles.loadingText}>加载中...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.userInfo}>
          <Text style={styles.welcomeText}>
            欢迎, {userData?.username || '用户'}
          </Text>
          <View style={styles.pointsContainer}>
            <MaterialIcons name="stars" size={20} color="#ffc107" />
            <Text style={styles.pointsBalance}>{userPoints} 积分</Text>
          </View>
        </View>
        <TouchableOpacity 
          style={styles.logoutButton}
          onPress={handleLogout}
        >
          <MaterialIcons name="logout" size={24} color="#666" />
        </TouchableOpacity>
      </View>

      <Text style={styles.sectionTitle}>可观看视频</Text>
      <View style={styles.categoryBar}>
        <TouchableOpacity 
          style={[styles.categoryButton, activeCategory === 'hot' && styles.categoryButtonActive]}
          onPress={() => { setActiveCategory('hot'); setCurrentPage(1); }}
        >
          <Text style={[styles.categoryButtonText, activeCategory === 'hot' && styles.categoryButtonTextActive]}>热门推荐</Text>
        </TouchableOpacity>
        <TouchableOpacity 
          style={[styles.categoryButton, activeCategory === 'all' && styles.categoryButtonActive]}
          onPress={() => { setActiveCategory('all'); setCurrentPage(1); }}
        >
          <Text style={[styles.categoryButtonText, activeCategory === 'all' && styles.categoryButtonTextActive]}>全部影片</Text>
        </TouchableOpacity>
      </View>
      
      {filteredVideos.length === 0 ? (
        <View style={styles.emptyContainer}>
          <MaterialIcons name="videocam-off" size={60} color="#ccc" />
          <Text style={styles.emptyText}>暂无可观看视频</Text>
        </View>
      ) : (
        <>
          <FlatList
            data={pagedVideos}
            renderItem={renderVideoItem}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.videoList}
            showsVerticalScrollIndicator={false}
            numColumns={2}
          />
          <View style={styles.pagination}>
            <TouchableOpacity 
              style={[styles.pageButton, currentPage === 1 && styles.pageButtonDisabled]} 
              onPress={goPrev}
              disabled={currentPage === 1}
            >
              <Text style={[styles.pageButtonText, currentPage === 1 && styles.pageButtonTextDisabled]}>上一页</Text>
            </TouchableOpacity>
            <Text style={styles.pageInfo}>{currentPage} / {totalPages}</Text>
            <TouchableOpacity 
              style={[styles.pageButton, currentPage === totalPages && styles.pageButtonDisabled]} 
              onPress={goNext}
              disabled={currentPage === totalPages}
            >
              <Text style={[styles.pageButtonText, currentPage === totalPages && styles.pageButtonTextDisabled]}>下一页</Text>
            </TouchableOpacity>
          </View>
        </>
      )}
    </View>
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
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 15,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  userInfo: {
    flex: 1,
  },
  welcomeText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  pointsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 5,
  },
  pointsBalance: {
    marginLeft: 5,
    fontSize: 14,
    color: '#666',
  },
  logoutButton: {
    padding: 5,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    margin: 15,
    color: '#333',
  },
  videoList: {
    paddingHorizontal: 10,
    paddingBottom: 10,
  },
  videoCard: {
    backgroundColor: '#fff',
    borderRadius: 10,
    marginBottom: 15,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 5,
    elevation: 3,
    flex: 1,
    marginHorizontal: 5,
  },
  thumbnailContainer: {
    position: 'relative',
  },
  thumbnail: {
    width: '100%',
    height: 140,
    resizeMode: 'cover',
  },
  pointsBadge: {
    position: 'absolute',
    bottom: 10,
    right: 10,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 15,
  },
  watchedBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: 'rgba(76,175,80,0.9)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  watchedBadgeText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  pointsText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  hotBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: 'rgba(231,76,60,0.95)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  hotBadgeText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
    marginLeft: 4,
  },
  videoInfo: {
    padding: 15,
  },
  videoTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 5,
  },
  videoDescription: {
    fontSize: 14,
    color: '#666',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  emptyText: {
    marginTop: 10,
    fontSize: 16,
    color: '#999',
  },
  categoryBar: {
    flexDirection: 'row',
    paddingHorizontal: 15,
    marginBottom: 10,
  },
  categoryButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#ddd',
    marginRight: 10,
    backgroundColor: '#fff',
  },
  categoryButtonActive: {
    borderColor: '#4a90e2',
    backgroundColor: '#e6f0fb',
  },
  categoryButtonText: {
    color: '#666',
    fontSize: 14,
  },
  categoryButtonTextActive: {
    color: '#4a90e2',
    fontWeight: 'bold',
  },
  pagination: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 10,
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#eee',
  },
  pageButton: {
    paddingHorizontal: 15,
    paddingVertical: 8,
    backgroundColor: '#4a90e2',
    borderRadius: 5,
    marginHorizontal: 10,
  },
  pageButtonDisabled: {
    backgroundColor: '#ddd',
  },
  pageButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  pageButtonTextDisabled: {
    color: '#999',
  },
  pageInfo: {
    fontSize: 14,
    color: '#333',
  },
});

export default HomeScreen;