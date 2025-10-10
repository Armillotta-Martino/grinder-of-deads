import express from 'express';
import { InitResponse, IncrementResponse, DecrementResponse } from '../shared/types/api';
import { redis, reddit, createServer, context, getServerPort } from '@devvit/web/server';
import { createPost } from './core/post';
import { 
  joinGame, 
  updatePlayer, 
  spawnZombie, 
  damageZombie, 
  startWave, 
  buyShopItem,
  getPlayerProgress,
  updatePlayerProgress
} from './core/game';

const app = express();

// Middleware for JSON body parsing
app.use(express.json());
// Middleware for URL-encoded body parsing
app.use(express.urlencoded({ extended: true }));
// Middleware for plain text body parsing
app.use(express.text());

const router = express.Router();

router.get<{ postId: string }, InitResponse | { status: string; message: string }>(
  '/api/init',
  async (_req, res): Promise<void> => {
    const { postId } = context;

    if (!postId) {
      console.error('API Init Error: postId not found in devvit context');
      res.status(400).json({
        status: 'error',
        message: 'postId is required but missing from context',
      });
      return;
    }

    try {
      const [count, username] = await Promise.all([
        redis.get('count'),
        reddit.getCurrentUsername(),
      ]);

      res.json({
        type: 'init',
        postId: postId,
        count: count ? parseInt(count) : 0,
        username: username ?? 'anonymous',
      });
    } catch (error) {
      console.error(`API Init Error for post ${postId}:`, error);
      let errorMessage = 'Unknown error during initialization';
      if (error instanceof Error) {
        errorMessage = `Initialization failed: ${error.message}`;
      }
      res.status(400).json({ status: 'error', message: errorMessage });
    }
  }
);

router.post<{ postId: string }, IncrementResponse | { status: string; message: string }, unknown>(
  '/api/increment',
  async (_req, res): Promise<void> => {
    const { postId } = context;
    if (!postId) {
      res.status(400).json({
        status: 'error',
        message: 'postId is required',
      });
      return;
    }

    res.json({
      count: await redis.incrBy('count', 1),
      postId,
      type: 'increment',
    });
  }
);

router.post<{ postId: string }, DecrementResponse | { status: string; message: string }, unknown>(
  '/api/decrement',
  async (_req, res): Promise<void> => {
    const { postId } = context;
    if (!postId) {
      res.status(400).json({
        status: 'error',
        message: 'postId is required',
      });
      return;
    }

    res.json({
      count: await redis.incrBy('count', -1),
      postId,
      type: 'decrement',
    });
  }
);

router.post('/internal/on-app-install', async (_req, res): Promise<void> => {
  try {
    const post = await createPost();

    res.json({
      status: 'success',
      message: `Post created in subreddit ${context.subredditName} with id ${post.id}`,
    });
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    res.status(400).json({
      status: 'error',
      message: 'Failed to create post',
    });
  }
});

router.post('/internal/menu/post-create', async (_req, res): Promise<void> => {
  try {
    const post = await createPost();

    res.json({
      navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.id}`,
    });
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    res.status(400).json({
      status: 'error',
      message: 'Failed to create post',
    });
  }
});

// Game API endpoints
router.post('/api/game/join', async (req, res): Promise<void> => {
  try {
    const response = await joinGame(req.body);
    res.json(response);
  } catch (error) {
    console.error('Error joining game:', error);
    res.status(500).json({ success: false, message: 'Failed to join game' });
  }
});

router.post('/api/game/update-player', async (req, res): Promise<void> => {
  try {
    const response = await updatePlayer(req.body);
    res.json(response);
  } catch (error) {
    console.error('Error updating player:', error);
    res.status(500).json({ success: false, message: 'Failed to update player' });
  }
});

router.post('/api/game/spawn-zombie', async (req, res): Promise<void> => {
  try {
    const response = await spawnZombie(req.body);
    res.json(response);
  } catch (error) {
    console.error('Error spawning zombie:', error);
    res.status(500).json({ success: false, message: 'Failed to spawn zombie' });
  }
});

router.post('/api/game/damage-zombie', async (req, res): Promise<void> => {
  try {
    const response = await damageZombie(req.body);
    res.json(response);
  } catch (error) {
    console.error('Error damaging zombie:', error);
    res.status(500).json({ success: false, message: 'Failed to damage zombie' });
  }
});

router.post('/api/game/start-wave', async (req, res): Promise<void> => {
  try {
    const response = await startWave(req.body);
    res.json(response);
  } catch (error) {
    console.error('Error starting wave:', error);
    res.status(500).json({ success: false, message: 'Failed to start wave' });
  }
});

router.post('/api/game/buy-item', async (req, res): Promise<void> => {
  try {
    const response = await buyShopItem(req.body);
    res.json(response);
  } catch (error) {
    console.error('Error buying item:', error);
    res.status(500).json({ success: false, message: 'Failed to buy item' });
  }
});

router.post('/api/game/player-progress', async (req, res): Promise<void> => {
  try {
    const response = await getPlayerProgress(req.body);
    res.json(response);
  } catch (error) {
    console.error('Error getting player progress:', error);
    res.status(500).json({ success: false, message: 'Failed to get player progress' });
  }
});

router.post('/api/game/update-progress', async (req, res): Promise<void> => {
  try {
    const response = await updatePlayerProgress(req.body);
    res.json(response);
  } catch (error) {
    console.error('Error updating player progress:', error);
    res.status(500).json({ success: false, message: 'Failed to update player progress' });
  }
});

app.use(router);

const server = createServer(app);
server.on('error', (err) => console.error(`server error; ${err.stack}`));
server.listen(getServerPort());
